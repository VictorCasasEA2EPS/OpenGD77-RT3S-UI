(() => {
  'use strict';

  const source = window.PREVIEW_DATA;
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const pathBox = document.getElementById('path');
  const statusBox = document.getElementById('status');
  const editor = document.getElementById('data-editor');
  const screenChoice = document.getElementById('screen-choice');
  const volumeLevel = document.getElementById('volume-level');
  const volumeValue = document.getElementById('volume-value');
  const stack = [{ kind: 'homeChannel', index: 0 }];
  const optionValues = {};
  let language = 'spanish';
  let theme = 'day';
  let channelIndex = 0;
  let showChannelDetails = false;
  let vfoSweep = false;
  let vfoTxFocus = false;
  let rows = [];
  let armedModifier = null;
  let longNext = false;
  let pendingGreen = false;
  let pendingDigits = '';
  let hashCount = 0;
  let quickSlotPending = false;
  let keyboardLocked = false;
  let pttLocked = false;
  let monitor = false;
  let scanning = false;
  let recording = false;
  let vfoNumber = 'A';
  let squelch = 50;
  let notice = '';
  let contactIndex = 0;
  let poweredOn = true;
  let sk1Previewed = false;

  const defaults = {
    zone: 'Local',
    volume: 50,
    channels: [
      { zone: 'Local', name: 'Repeater DMR', rx: '438.50000', tx: '430.90000', mode: 'DMR', contact: 'TG 214', tg: '214', ts: '2', cc: '1', tone: '', power: '5W' },
      { zone: 'Local', name: 'Simplex FM', rx: '145.50000', tx: '145.50000', mode: 'FM', contact: '', tg: '', ts: '', cc: '', tone: '88.5Hz', power: '1W' },
      { zone: 'Local', name: 'UHF Demo', rx: '433.50000', tx: '433.50000', mode: 'FM', contact: '', tg: '', ts: '', cc: '', tone: '', power: '5W' },
      { zone: 'Viaje', name: 'DMR Viaje', rx: '439.12500', tx: '431.52500', mode: 'DMR', contact: 'TG 91', tg: '91', ts: '1', cc: '1', tone: '', power: '5W' },
      { zone: 'Viaje', name: 'VHF Llamada', rx: '145.50000', tx: '145.50000', mode: 'FM', contact: '', tg: '', ts: '', cc: '', tone: '', power: '1W' },
    ],
    contacts: ['TG 214', 'TG 91', 'Local 9', 'PC Demo'],
    heard: ['EA2ABC  TG214', 'EA4XYZ  TG91', 'EA1QRS  Local'],
    vfo: { rx: '145.50000', tx: '145.50000', mode: 'FM', contact: '', tone: '', power: '1W' },
    gps: { lat: '41.12345', lon: '01.23456', altitude: '412', speed: '0', satellites: '7' },
    satellite: { name: 'ISS', aos: '12:40', rx: '145.800', tx: '145.990' },
    battery: '83', signal: '6',
  };

  function loadSamples() {
    try {
      const saved = JSON.parse(localStorage.getItem('opengd77-ui-preview-v2'));
      if (saved && Array.isArray(saved.channels) && saved.channels.length) return {
        ...structuredClone(defaults), ...saved,
        gps: { ...defaults.gps, ...saved.gps },
        satellite: { ...defaults.satellite, ...saved.satellite },
      };
    } catch (_) { /* file:// storage can be disabled */ }
    return structuredClone(defaults);
  }
  let sample = loadSamples();
  sample.volume = Number.isFinite(Number(sample.volume)) ? Math.max(0, Math.min(100, Number(sample.volume))) : 50;
  volumeLevel.value = String(sample.volume);
  volumeValue.value = `${sample.volume}%`;
  const saveSamples = () => { try { localStorage.setItem('opengd77-ui-preview-v2', JSON.stringify(sample)); } catch (_) { /* optional */ } };
  const frame = () => stack.at(-1);
  const strings = () => source.languages[language];
  const text = field => strings()[field] || field.replaceAll('_', ' ');
  const colors = () => theme === 'day' ? { bg: '#fff', fg: '#000' } : { bg: '#000', fg: '#fff' };
  const fieldFor = n => source.menuFields[n] || `menu_${n}`;
  const currentZoneChannels = () => sample.channels.map((channel, index) => ({ channel, index })).filter(item => item.channel.zone === sample.zone);
  const currentChannel = () => sample.channels[Math.min(channelIndex, sample.channels.length - 1)];

  const destinations = {
    3: 'zones', 4: 'rssi', 6: 'contacts', 7: 'lastHeard', 8: 'firmware',
    9: 'options', 12: 'channelDetails', 150: 'radioInfo', 173: 'satellite', 195: 'gps',
    190: 'general', 191: 'radio', 10: 'display', 11: 'sound', 13: 'language',
    206: 'calibration', 218: 'theme', 257: 'aprs', 280: 'reset',
    15: 'dmrContacts', 139: 'dtmfContacts', 14: 'newContact',
  };
  const titles = {
    main: 'menu', contacts: 'contacts', options: 'options', zones: 'zones',
    rssi: 'rssi', lastHeard: 'last_heard', firmware: 'firmware_info',
    channelDetails: 'channel_details', radioInfo: 'radio_info', satellite: 'satellite',
    gps: 'gps', general: 'general_options', radio: 'radio_options',
    display: 'display_options', sound: 'sound_options', aprs: 'aprs_options',
    language: 'language', theme: 'theme_chooser', themeItems: 'theme_options',
    calibration: 'calibration', reset: 'reset_configuration',
    dmrContacts: 'dmr_contacts', dtmfContacts: 'dtmf_contact_list', newContact: 'new_contact',
    contactInfo: 'contact_details', heardInfo: 'last_heard',
  };
  const gallery = [
    ['homeChannel', 'Pantalla principal · Canal'], ['homeDetails', 'Canal · Frecuencias RX/TX'],
    ['homeVfo', 'VFO · Frecuencias'], ['sweep', 'VFO · Barrido y cascada'],
    ['main', 'Menú principal'], ['zones', 'Zonas'], ['contacts', 'Contactos'],
    ['dmrContacts', 'Contactos DMR'], ['dtmfContacts', 'Contactos DTMF'],
    ['channelDetails', 'Detalles de canal'], ['rssi', 'RSSI'], ['firmware', 'Info Firmware'],
    ['options', 'Opciones'], ['general', 'Opciones generales'], ['radio', 'Opciones radio'],
    ['display', 'Opciones pantalla'], ['sound', 'Opciones sonido'],
    ['language', 'Idioma'], ['theme', 'Temas'], ['themeItems', 'Colores del tema'],
    ['aprs', 'Opciones APRS'], ['lastHeard', 'Escuchados'], ['radioInfo', 'Radio info'],
    ['satellite', 'Satélites'], ['gps', 'GPS'], ['calibration', 'Calibración'],
    ['newContact', 'Nuevo contacto'], ['reset', 'Restablecer'],
    ['quickMenu', 'Menú rápido'], ['quickSlots', 'Casillas rápidas'],
    ['talkgroup', 'Grupo de llamada'], ['privateCall', 'Llamada privada'],
    ['sms', 'Mensajes SMS'], ['wiresX', 'WIRES-X'], ['squelch', 'Squelch FM'],
  ];
  gallery.forEach(([kind, name]) => screenChoice.add(new Option(name, kind)));

  function title(kind) {
    if (kind === 'homeChannel' || kind === 'homeDetails') return 'Canal';
    if (kind === 'homeVfo' || kind === 'sweep') return 'VFO';
    return text(titles[kind] || kind);
  }

  function entries(kind) {
    if (source.menus[kind]) return source.menus[kind].map(n => ({ field: fieldFor(n), next: destinations[n] }));
    if (source.optionFields[kind]) return source.optionFields[kind].map(field => ({ field, setting: true }));
    if (kind === 'zones') return [...new Set(sample.channels.map(item => item.zone))].map(zone => ({ label: zone, zone }));
    if (kind === 'dmrContacts') return sample.contacts.map(contact => ({ label: contact, next: 'contactInfo' }));
    if (kind === 'dtmfContacts') return ['DTMF Demo', 'Emergencia'].map(label => ({ label, next: 'contactInfo' }));
    if (kind === 'language') return [{ label: 'English', lang: 'english' }, { label: 'Spanish', lang: 'spanish' }];
    if (kind === 'theme') return [{ field: 'daytime_theme_day', theme: 'day' }, { field: 'daytime_theme_night', theme: 'night' }];
    if (kind === 'themeItems') return source.themeFields.map(field => ({ field, colorItem: true }));
    if (kind === 'lastHeard') return sample.heard.map(label => ({ label, next: 'heardInfo' }));
    if (kind === 'quickMenu') return [
      { label: 'Casillas rápidas', next: 'quickSlots' }, { label: 'Detalles RX/TX', action: 'details' },
      { label: 'Zonas', next: 'zones' }, { label: 'Escanear', action: 'scan' },
      { label: 'Potencia', action: 'power' }, { label: 'Squelch FM', next: 'squelch' },
    ];
    if (kind === 'quickSlots') return Array.from({ length: 9 }, (_, i) => ({ label: `${i + 1}: ${gallery[(i + 4) % gallery.length][1]}`, slot: i + 1 }));
    if (kind === 'squelch') return [{ label: `Squelch: ${squelch}%`, setting: true, field: 'squelch' }];
    if (kind === 'channelDetails') {
      const ch = currentChannel(), digital = ch.mode === 'DMR', na = text('n_a'), none = text('none');
      return [
        { label: ch.name }, { label: `Rx:${ch.rx}MHz` }, { label: `Tx:${ch.tx}MHz` },
        ['mode', ch.mode], ['use_location_short', text('no')], ['latitude_short', '---'], ['longitude_short', '---'],
        ['dmr_id', digital ? none : na], ['colour_code', digital ? ch.cc || '1' : na],
        ['timeSlot', digital ? ch.ts || '1' : na], ['tg_list', digital ? none : na],
        ['contact', digital ? ch.contact || none : na],
        { label: `Rx CSS:${digital ? na : ch.tone || none}` }, { label: `Tx CSS:${digital ? na : ch.tone || none}` },
        ['bandwidth', digital ? na : '12.5kHz'], ['stepFreq', '12.50kHz'], ['tot', text('off')],
        ['rx_only', text('no')], ['zone_skip', text('no')], ['all_skip', text('no')],
        { label: `VOX:${text('off')}` }, ['channel_power', ch.power],
        ['squelch', digital ? na : '50%'], ['beep', text('yes')], ['eco', text('yes')],
        ['transmitTalkerAliasTS1', digital ? text('off') : na],
        ['transmitTalkerAliasTS2', digital ? text('off') : na],
        ['APRS', none], ['dmr_force_dmo', digital ? text('no') : na],
      ].map(item => Array.isArray(item) ? { field: item[0], value: item[1] } : item);
    }
    if (kind === 'calibration') return ['freq_set_UHF', 'cal_frequency', 'cal_pwr', 'pwr_set', 'rx_tune'].map(field => ({ field, value: '0' }));
    if (kind === 'newContact') return [['name', 'Contacto'], ['type', text('group')], ['dmr_id', '214']].map(([field, value]) => ({ field, value }));
    return [];
  }
  const label = item => item.label || text(item.field);

  function fontLine(value, x, y, font = 'font_8x16', color = colors().fg, align = 'left') {
    const bytes = source.fonts[font];
    const first = bytes[2], last = bytes[3], width = bytes[4], height = bytes[5], stride = bytes[7];
    const chars = Array.from(String(value));
    if (align === 'center') x = Math.floor((160 - Math.min(chars.length * width, 160)) / 2);
    if (align === 'right') x = Math.max(0, 160 - chars.length * width - x);
    ctx.fillStyle = color;
    chars.forEach((char, i) => {
      if (char === ' ' || x + (i + 1) * width > 160) return;
      const code = char.charCodeAt(0);
      const offset = 8 + ((code >= first && code <= last ? code : 63) - first) * stride;
      for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
          if (bytes[offset + px + Math.floor(py / 8) * width] & (1 << (py % 8))) ctx.fillRect(x + i * width + px, y + py, 1, 1);
        }
      }
    });
  }

  function clearScreen() { ctx.fillStyle = colors().bg; ctx.fillRect(0, 0, 160, 128); rows = []; }
  function menuTitle(name) { const p = colors(); ctx.fillStyle = p.fg; ctx.fillRect(0, 13, 160, 1); fontLine(name, 0, 3, 'font_8x8', p.fg, 'center'); }
  function selectedRect(y, x = 4, width = 152) { ctx.fillStyle = colors().fg; ctx.beginPath(); ctx.roundRect(x, y, width, 16, 2); ctx.fill(); }
  function menuOffset(count, selected, relative) {
    if (count < 7) { const start = Math.floor((7 - count) / 2); const iter = relative + 4; if (iter <= start || iter > start + count) return -1; }
    return (selected + relative + count) % count;
  }
  function optionExample(field, group) {
    if (field === 'text_size') return ['1', '2'];
    if (field.includes('brightness')) return ['10%', '30%', '50%', '70%', '100%'];
    if (field === 'battery') return ['%', 'V'];
    if (field === 'mode' && group === 'display') return [text('Auto'), text('manual'), text('squelch')];
    if (field === 'mode' && group === 'radio') return ['5W', '10W'];
    if (field === 'scan_mode') return [text('hold'), text('pause'), text('stop')];
    if (field === 'hotspot_mode') return [text('off'), 'MMDVM', 'BlueDV'];
    if (field === 'gps') return [text('off'), text('on'), 'NMEA'];
    if (field === 'priority_order') return ['Ct/DB/TA', 'DB/Ct/TA', 'TA/Ct/DB'];
    if (field === 'contact') return [text('one_line'), text('two_lines'), text('Auto')];
    if (field === 'timeZone') return ['UTC', 'UTC+1', 'UTC+2'];
    if (field === 'audio_prompt') return [text('off'), text('beep'), text('voice')];
    if (field.includes('power')) return [text('off'), '1W', '5W'];
    if (field.includes('gain') || field.includes('level') || field.includes('threshold')) return ['0', '1', '2', '3', '4'];
    if (field.includes('time') || field.includes('delay') || field.includes('interval') || field.includes('rate') || field.includes('tail')) return ['0s', '5s', '10s', '30s'];
    if (field.includes('squelch') || field.includes('volume')) return ['0%', '25%', '50%', '75%'];
    return [text('off'), text('on')];
  }

  function renderList(kind) {
    const list = entries(kind), p = colors();
    clearScreen(); menuTitle(title(kind));
    if (!list.length) { fontLine(text('list_empty'), 0, 64, 'font_8x16', p.fg, 'center'); return; }
    for (let rel = -3; rel <= 3; rel++) {
      const index = menuOffset(list.length, frame().index, rel);
      if (index < 0) continue;
      const item = list[index], y = 64 + rel * 16, selected = index === frame().index;
      if (selected) selectedRect(y);
      let value = label(item);
      if (item.setting) { const choices = optionExample(item.field, kind); value += ':' + choices[(optionValues[`${kind}:${item.field}`] || 0) % choices.length]; }
      if (item.value !== undefined) value += ':' + item.value;
      fontLine(value, 8, y, 'font_8x16', selected ? p.bg : p.fg);
      if (item.colorItem) { ctx.fillStyle = ['#000', '#fff', '#666', '#4180cf', '#bf532e'][index % 5]; ctx.fillRect(138, y + 2, 14, 12); ctx.strokeStyle = selected ? p.bg : p.fg; ctx.strokeRect(137.5, y + 1.5, 15, 13); }
      rows.push({ top: y, bottom: y + 16, index });
    }
  }

  function radioHeader(item, sweeping = false) {
    const p = colors(), mode = item.mode || 'FM';
    ctx.fillStyle = p.bg; ctx.fillRect(0, 0, 160, 10);
    fontLine(sweeping ? '+/-100kHz' : mode, 1, 2, 'font_6x8', p.fg);
    if (!sweeping) {
      if (mode === 'DMR') fontLine(`TS${item.ts || '1'}`, 29, 2, 'font_6x8', p.fg);
      fontLine(item.power || '1W', 57, 2, 'font_6x8', p.fg);
      if (mode === 'DMR') fontLine(`CC${item.cc || '1'}`, 87, 2, 'font_6x8', p.fg);
      fontLine(`${sample.battery}%`, 133, 2, 'font_6x8', p.fg);
      ctx.strokeStyle = p.fg; ctx.strokeRect(1, 11, 158, 3);
      ctx.fillStyle = p.fg; ctx.fillRect(2, 12, Math.max(1, Math.min(156, Number(sample.signal) * 16)), 1);
    }
  }
  function freqLine(prefix, frequency, y, focus = false) {
    const p = colors();
    fontLine(`${focus ? '>' : ' '}${prefix}`, 0, y, 'font_8x16', p.fg);
    fontLine(String(frequency || '---.-----'), 28, y, 'font_8x16', p.fg);
    fontLine('MHz', 136, y, 'font_8x16', p.fg);
  }
  function renderChannel() {
    const item = currentChannel(), p = colors();
    clearScreen(); radioHeader(item);
    if (showChannelDetails) {
      if (item.mode === 'DMR') fontLine(`TG ${item.tg || '214'}`, 0, 24, 'font_8x16', p.fg, 'center');
      else { fontLine(`Rx:${item.tone || text('none')}|Tx:${item.tone || text('none')}`, 0, 24, 'font_6x8', p.fg, 'center'); fontLine('SQL:50%', 0, 33, 'font_6x8', p.fg, 'center'); }
      freqLine('R', item.rx, 80); freqLine('T', item.tx, 96);
    } else {
      if (item.mode === 'DMR') fontLine(item.contact || `TG ${item.tg}`, 0, 24, 'font_8x16', p.fg, 'center');
      fontLine(item.name, 0, 64, 'font_8x16', p.fg, 'center');
      const inZone = currentZoneChannels();
      const position = inZone.findIndex(entry => entry.index === channelIndex) + 1;
      fontLine(`${sample.zone} Ch:${position}`, 0, 114, 'font_6x8', p.fg, 'center');
    }
    if (monitor || scanning || keyboardLocked || pttLocked) fontLine([monitor && 'MON', scanning && 'SCAN', keyboardLocked && 'LOCK', pttLocked && 'PTT!'].filter(Boolean).join(' '), 0, 104, 'font_6x8', p.fg, 'center');
  }
  function renderVfo() {
    const item = sample.vfo, p = colors();
    clearScreen(); radioHeader(item);
    if (item.mode === 'DMR') fontLine(item.contact || 'TG 214', 0, 24, 'font_8x16', p.fg, 'center');
    freqLine('R', item.rx, 80, !vfoTxFocus); freqLine('T', item.tx, 96, vfoTxFocus);
    fontLine(`VFO ${vfoNumber} ${item.rx} MHz`, 0, 114, 'font_6x8', p.fg, 'center');
  }
  function renderSweep() {
    const p = colors(); clearScreen(); radioHeader(sample.vfo, true);
    const height = 26, barsY = 10, fallsY = 36;
    const gain = Math.max(0, Math.min(9, Number(sample.signal))) / 9;
    for (let x = 0; x < 160; x++) {
      const level = Math.max(1, Math.round(2 + gain * (4 + 15 * Math.exp(-(((x - 81) / 10) ** 2)) + 4 * Math.exp(-(((x - 38) / 6) ** 2)) + ((x * 19) % 7))));
      ctx.fillStyle = p.fg; ctx.fillRect(x, barsY + height - level, 1, level);
      for (let y = fallsY; y < 88; y += 2) {
        const strength = gain * (Math.sin((x - 80) / 8) + Math.cos((y + x) / 13) + 3 * Math.exp(-(((x - 80) / 12) ** 2)));
        ctx.fillStyle = strength > 2.4 ? '#f5b22f' : strength > 1.1 ? '#419cd5' : theme === 'day' ? '#e5e5e5' : '#16293f';
        ctx.fillRect(x, y, 1, 2);
      }
    }
    fontLine('145.400', 2, 88, 'font_6x8', p.fg);
    fontLine('145.600', 2, 88, 'font_6x8', p.fg, 'right');
    freqLine('R', sample.vfo.rx, 96);
  }

  function renderRssi() {
    const p = colors(); clearScreen(); menuTitle('RSSI');
    fontLine(`${-125 + Number(sample.signal) * 5}dBm`, 0, 34, 'font_8x16', p.fg, 'center');
    ctx.strokeStyle = p.fg; ctx.strokeRect(10, 70, 145, 12);
    ctx.fillStyle = p.fg; ctx.fillRect(12, 72, Number(sample.signal) * 13, 8);
    for (let i = 1; i <= 9; i += 2) fontLine(String(i), 8 + i * 14, 88, 'font_8x8', p.fg);
    fontLine('S', 1, 72, 'font_6x8', p.fg);
  }
  function renderFirmware() {
    const p = colors(); clearScreen();
    fontLine('OpenGD77', 0, 5, 'font_8x16', p.fg, 'center');
    fontLine(text('built'), 0, 20, 'font_8x8', p.fg, 'center');
    fontLine('2026-06-09', 0, 30, 'font_8x8', p.fg, 'center');
    fontLine('[ b7a0d36 D ]', 0, 40, 'font_8x8', p.fg, 'center');
    fontLine('CPU:STM', 0, 50, 'font_8x8', p.fg, 'center');
    ['CPU Sig  :0x0413', 'CPU Rev  :0x1000', 'CPU Pack :0x0000', 'CPU Flash:1024kb'].forEach((line, i) => fontLine(line, 8, 64 + i * 10, 'font_8x8', p.fg));
  }
  function renderRadioInfo() {
    const p = colors(); clearScreen(); menuTitle(text('battery'));
    fontLine(`${sample.battery}%`, 0, 48, 'font_8x16', p.fg, 'center');
    ctx.strokeStyle = p.fg; ctx.strokeRect(39, 72, 81, 31); ctx.strokeRect(120, 81, 5, 12);
    ctx.fillStyle = p.fg; ctx.fillRect(42, 75, Math.max(0, Math.min(75, Number(sample.battery) * .75)), 25);
    fontLine('7.8V', 0, 110, 'font_8x8', p.fg, 'center');
  }
  function renderGps() {
    const p = colors(); clearScreen(); menuTitle(text('gps'));
    fontLine(`3D FIX  ${sample.gps.satellites} SAT`, 0, 19, 'font_8x8', p.fg, 'center');
    fontLine(`N ${sample.gps.lat}`, 8, 43, 'font_8x16', p.fg);
    fontLine(`W ${sample.gps.lon}`, 8, 60, 'font_8x16', p.fg);
    fontLine(`Alt: ${sample.gps.altitude} m`, 8, 82, 'font_8x8', p.fg);
    fontLine(`Vel: ${sample.gps.speed} km/h`, 8, 96, 'font_8x8', p.fg);
    fontLine('Posicion simulada', 0, 116, 'font_6x8', p.fg, 'center');
  }
  function renderSatellite() {
    const p = colors(); clearScreen(); menuTitle(text('satellite'));
    fontLine(sample.satellite.name, 0, 28, 'font_8x16', p.fg, 'center');
    fontLine(`AOS ${sample.satellite.aos}`, 0, 57, 'font_8x8', p.fg, 'center');
    fontLine(`RX ${sample.satellite.rx}`, 0, 78, 'font_8x16', p.fg, 'center');
    fontLine(`TX ${sample.satellite.tx}`, 0, 97, 'font_8x16', p.fg, 'center');
  }
  function renderSingle(kind) {
    const p = colors(); clearScreen(); menuTitle(title(kind));
    if (kind === 'reset') { fontLine(text('reset_configuration'), 0, 46, 'font_8x8', p.fg, 'center'); fontLine('No modifica datos', 0, 66, 'font_8x8', p.fg, 'center'); }
    else if (kind === 'contactInfo' || kind === 'heardInfo') {
      fontLine(frame().label || 'TG 214', 0, 40, 'font_8x16', p.fg, 'center');
      fontLine('ID:214', 0, 66, 'font_8x8', p.fg, 'center');
      fontLine('TS:2  CC:1', 0, 80, 'font_8x8', p.fg, 'center');
    } else if (kind === 'talkgroup') {
      fontLine(`TG ${sample.vfo.tg || currentChannel().tg || '214'}`, 0, 42, 'font_8x16', p.fg, 'center');
      fontLine('Grupo de llamada', 0, 68, 'font_8x8', p.fg, 'center');
    } else if (kind === 'privateCall') {
      fontLine(frame().label || 'ID 214', 0, 42, 'font_8x16', p.fg, 'center');
      fontLine('Llamada privada', 0, 68, 'font_8x8', p.fg, 'center');
    } else if (kind === 'sms') fontLine('SMS de muestra', 0, 55, 'font_8x16', p.fg, 'center');
    else if (kind === 'wiresX') fontLine('WIRES-X', 0, 55, 'font_8x16', p.fg, 'center');
    else fontLine(text('list_empty'), 0, 64, 'font_8x16', p.fg, 'center');
  }

  function render() {
    if (!poweredOn) { clearScreen(); pathBox.textContent = 'Equipo apagado'; statusBox.textContent = notice || 'Pulsa Volumen para encender.'; updateControls(); return; }
    const kind = frame().kind;
    if (kind === 'homeChannel') renderChannel();
    else if (kind === 'homeVfo') vfoSweep ? renderSweep() : renderVfo();
    else if (kind === 'rssi') renderRssi();
    else if (kind === 'firmware') renderFirmware();
    else if (kind === 'radioInfo') renderRadioInfo();
    else if (kind === 'gps') renderGps();
    else if (kind === 'satellite') renderSatellite();
    else if (['reset', 'contactInfo', 'heardInfo', 'talkgroup', 'privateCall', 'sms', 'wiresX'].includes(kind)) renderSingle(kind);
    else renderList(kind);
    const path = stack.map(f => title(f.kind)).join(' › ');
    pathBox.textContent = kind === 'homeChannel' && showChannelDetails ? 'Canal › RX/TX' : path;
    statusBox.textContent = (kind === 'homeChannel' ? `Memoria ${channelIndex + 1}/${sample.channels.length}: ${currentChannel().name}. ${showChannelDetails ? 'Frecuencias y datos del canal.' : 'Pulsa SK2 + VERDE para ver las frecuencias.'}` :
      kind === 'homeVfo' ? (vfoSweep ? 'Barrido y cascada con señal simulada.' : 'Frecuencias VFO de ejemplo. ↑/↓ varía la frecuencia.') :
      source.optionFields[kind] || kind === 'themeItems' ? 'Valores y colores de muestra; no cambian el firmware.' :
      ['gps', 'satellite', 'radioInfo', 'lastHeard', 'rssi'].includes(kind) ? 'Datos simulados para revisar la distribución visual.' :
      'Usa las flechas y VERDE/ROJO para recorrer la interfaz.') + (notice ? ` ${notice}` : '');
    screenChoice.value = kind === 'homeChannel' && showChannelDetails ? 'homeDetails' : kind === 'homeVfo' && vfoSweep ? 'sweep' : kind;
    updateControls();
  }

  function chooseChannel(delta) {
    const list = currentZoneChannels(); if (!list.length) return;
    let position = list.findIndex(entry => entry.index === channelIndex);
    if (position < 0) position = 0;
    channelIndex = list[(position + delta + list.length) % list.length].index;
    buildEditor();
  }
  function tuneVfo(delta) {
    const key = vfoTxFocus ? 'tx' : 'rx';
    const old = Number(sample.vfo[key]);
    if (Number.isFinite(old)) sample.vfo[key] = (old + delta * .0125).toFixed(5);
    saveSamples(); buildEditor();
  }
  function setScreen(kind, labelText = '') {
    stack.splice(0, stack.length, { kind, index: 0, label: labelText });
    if (kind !== 'homeChannel') showChannelDetails = false;
    if (kind !== 'homeVfo') vfoSweep = false;
    render();
  }
  function adjustPower(delta, maximum = false) {
    const item = frame().kind === 'homeVfo' ? sample.vfo : currentChannel();
    const powers = ['0.25W', '1W', '5W', '10W'];
    const index = Math.max(0, powers.indexOf(item.power));
    item.power = maximum ? powers.at(-1) : powers[(index + delta + powers.length) % powers.length];
    notice = `Potencia: ${item.power}.`;
    saveSamples(); buildEditor();
  }
  function adjustZone(delta = 1) {
    const zones = [...new Set(sample.channels.map(item => item.zone))];
    sample.zone = zones[(zones.indexOf(sample.zone) + delta + zones.length) % zones.length];
    channelIndex = currentZoneChannels()[0].index;
    notice = `Zona: ${sample.zone}.`;
    saveSamples(); buildEditor();
  }
  function activateQuickSlot(slot) {
    const targets = ['main', 'zones', 'contacts', 'options', 'channelDetails', 'gps', 'lastHeard', 'radioInfo', 'satellite'];
    notice = `Casilla rápida ${slot}.`;
    setScreen(targets[slot - 1]);
  }
  function updateControls() {
    const modifiers = [armedModifier?.toUpperCase(), longNext && 'MANTENER', pendingDigits && `Entrada: ${pendingDigits}`, hashCount && '#'.repeat(hashCount), quickSlotPending && 'Casilla rápida'].filter(Boolean);
    document.getElementById('modifier-status').textContent = modifiers.length ? modifiers.join(' · ') : 'Teclado listo';
    document.querySelectorAll('[data-key]').forEach(button => button.classList.toggle('active', armedModifier === button.dataset.key || (armedModifier === 'sk1+ptt' && ['sk1', 'ptt'].includes(button.dataset.key))));
    document.getElementById('hold-key').classList.toggle('active', longNext);
  }
  function commitDigits() {
    const digits = pendingDigits;
    pendingDigits = '';
    if (hashCount === 1) {
      sample.vfo.tg = digits || '214';
      notice = `TG ${sample.vfo.tg} de muestra.`;
      setScreen('talkgroup');
    } else if (hashCount === 2) {
      notice = `Llamada privada simulada: ID ${digits || '214'}.`;
      setScreen('privateCall', `ID ${digits || '214'}`);
    } else if (hashCount >= 3) {
      const selected = sample.contacts[contactIndex % Math.max(1, sample.contacts.length)] || 'TG 214';
      notice = `Contacto seleccionado: ${selected}.`;
      setScreen('contactInfo', selected);
    } else if (frame().kind === 'homeVfo') {
      if (digits) {
        const frequency = digits.includes('.') ? digits : `${digits.slice(0, 3)}.${digits.slice(3).padEnd(5, '0')}`;
        sample.vfo[vfoTxFocus ? 'tx' : 'rx'] = frequency;
        notice = `Frecuencia ${frequency} MHz.`;
        saveSamples(); buildEditor();
      }
    } else if (frame().kind === 'homeChannel') {
      const number = Number(digits);
      if (number >= 1 && number <= sample.channels.length) {
        channelIndex = number - 1; sample.zone = currentChannel().zone; buildEditor();
        notice = `Canal ${number}.`;
      } else notice = `Canal ${digits} no disponible en las memorias de muestra.`;
    }
    hashCount = 0;
    render();
  }
  function handleCombination(modifier, key, held) {
    if (modifier === 'sk1' && ['green', 'red', 'sk2', '0'].includes(key) && sk1Previewed) { showChannelDetails = !showChannelDetails; sk1Previewed = false; }
    if (modifier === 'sk1+ptt' && key === 'power') { poweredOn = true; recording = !recording; notice = recording ? 'Modo grabación simulado.' : 'Modo grabación desactivado.'; return true; }
    if (modifier === 'sk1' && key === 'sk2' && frame().kind === 'homeVfo') { notice = 'Escuchar entrada del repetidor VFO (simulado).'; return true; }
    if (modifier === 'sk1' && key === 'green') { stack.push({ kind: 'quickMenu', index: 0 }); notice = 'Menú rápido.'; return true; }
    if (modifier === 'sk1' && key === 'red') { theme = theme === 'day' ? 'night' : 'day'; document.getElementById('theme').value = theme; notice = `Perfil ${theme === 'day' ? 'día' : 'noche'}.`; return true; }
    if (modifier === 'sk1' && key === '0') { setScreen('sms'); notice = 'Mensajes SMS de muestra.'; return true; }
    if (modifier === 'sk2' && key === 'power') { poweredOn = true; setScreen('reset'); notice = 'Pantalla de borrar ajustes (simulada; no se borran datos).'; return true; }
    if (modifier === 'sk2' && key === 'green') { if (frame().kind === 'homeChannel') { showChannelDetails = !showChannelDetails; notice = 'Detalles del canal.'; } else setScreen('channelDetails'); return true; }
    if (modifier === 'sk2' && key === 'red') { setScreen('homeChannel'); notice = 'Llamada privada finalizada.'; return true; }
    if (modifier === 'sk2' && key === 'star') {
      if (keyboardLocked) { keyboardLocked = false; notice = 'Teclado desbloqueado.'; }
      else { const item = frame().kind === 'homeVfo' ? sample.vfo : currentChannel(); item.mode = ({ FM: 'C4FM', C4FM: 'DMR', DMR: 'FM' })[item.mode] || 'FM'; notice = `Modo ${item.mode}.`; saveSamples(); buildEditor(); }
      return true;
    }
    if (modifier === 'sk2' && ['selector-prev', 'selector-next'].includes(key)) {
      if (frame().kind === 'homeVfo') { sample.vfo.tx = sample.vfo.rx; notice = 'RX copiada a TX en VFO.'; saveSamples(); buildEditor(); }
      else adjustZone(key === 'selector-prev' ? -1 : 1);
      return true;
    }
    if (modifier === 'sk2' && ['up', 'down'].includes(key)) { adjustPower(key === 'up' ? 1 : -1, held && key === 'up'); return true; }
    if (modifier === 'sk2' && key === 'hash') { pttLocked = false; notice = 'PTT desbloqueado.'; return true; }
    if (modifier === 'ptt' && key === 'sk2') { notice = 'Tono de 1750 Hz simulado.'; return true; }
    if (modifier === 'ptt' && /^[0-9]$/.test(key)) { notice = `Tono DTMF ${key} simulado.`; return true; }
    return false;
  }
  function physicalKey(key) {
    const held = longNext;
    longNext = false;
    if (key === 'sk1' || key === 'sk2' || key === 'ptt') {
      if (held && !armedModifier) {
        if (key === 'sk2') { monitor = !monitor; notice = monitor ? 'Monitor FM activo.' : 'Monitor FM desactivado.'; }
        else if (key === 'sk1') { showChannelDetails = !showChannelDetails; notice = 'Frecuencias del canal.'; }
        else notice = pttLocked ? 'PTT bloqueado.' : 'Transmisión simulada; no emite RF.';
        render(); return;
      }
      if (armedModifier === key) {
        armedModifier = null;
        if (key === 'sk1') { if (!sk1Previewed) showChannelDetails = !showChannelDetails; sk1Previewed = false; notice = 'Frecuencias del canal.'; }
        else if (key === 'sk2') { if (held) { monitor = !monitor; notice = monitor ? 'Monitor FM activo.' : 'Monitor FM desactivado.'; } else notice = 'Último TG escuchado (simulado).'; }
        else notice = pttLocked ? 'PTT bloqueado.' : 'Transmisión simulada; no emite RF.';
        render(); return;
      }
      if (armedModifier && handleCombination(armedModifier, key, held)) { armedModifier = null; render(); return; }
      if (key === 'ptt' && armedModifier === 'sk1') armedModifier = 'sk1+ptt';
      else armedModifier = key;
      if (key === 'sk1' && frame().kind === 'homeChannel') { showChannelDetails = !showChannelDetails; sk1Previewed = true; notice = 'Frecuencias del canal.'; }
      else if (key === 'sk2' && !held) notice = 'SK2: pulsa otra tecla para una combinación.';
      else if (key === 'ptt') notice = pttLocked ? 'PTT bloqueado.' : 'PTT simulado; no emite RF.';
      render(); return;
    }
    const modifier = armedModifier;
    armedModifier = null;
    if (modifier && handleCombination(modifier, key, held)) { pendingGreen = false; render(); return; }
    sk1Previewed = false;
    if (keyboardLocked && !(pendingGreen && key === 'star')) { notice = 'Teclado bloqueado: SK2 + * para desbloquear.'; render(); return; }
    if (key === 'star' && pendingGreen) { pendingGreen = false; keyboardLocked = !keyboardLocked; setScreen('homeChannel'); notice = keyboardLocked ? 'Teclado bloqueado.' : 'Teclado desbloqueado.'; render(); return; }
    if (key === 'hash' && pendingGreen) { pendingGreen = false; pttLocked = !pttLocked; setScreen('homeChannel'); notice = pttLocked ? 'PTT bloqueado.' : 'PTT desbloqueado.'; render(); return; }
    if (key !== 'star' && key !== 'hash') pendingGreen = false;
    if (key === 'power') { poweredOn = !poweredOn; notice = poweredOn ? 'Equipo encendido.' : 'Equipo apagado.'; render(); return; }
    if (!poweredOn) { render(); return; }
    if (['selector-prev', 'selector-next'].includes(key)) {
      const delta = key === 'selector-prev' ? -1 : 1;
      if (frame().kind === 'homeChannel') chooseChannel(delta);
      else if (frame().kind === 'homeVfo') tuneVfo(delta);
      else { navigate(delta < 0 ? 'up' : 'down'); return; }
      render(); return;
    }
    if (key === 'green') {
      if (pendingDigits || hashCount) { commitDigits(); return; }
      pendingGreen = ['homeChannel', 'homeVfo'].includes(frame().kind);
      navigate('enter'); return;
    }
    if (key === 'red') {
      if (held && frame().kind === 'homeVfo') { vfoNumber = vfoNumber === 'A' ? 'B' : 'A'; notice = `VFO ${vfoNumber}.`; }
      else if (stack.length === 1 && ['homeChannel', 'homeVfo'].includes(frame().kind)) setScreen(frame().kind === 'homeChannel' ? 'homeVfo' : 'homeChannel');
      else navigate('back');
      render(); return;
    }
    if (key === 'star') { quickSlotPending = true; setScreen('quickSlots'); notice = 'Pulsa una casilla del 1 al 9.'; render(); return; }
    if (key === 'hash') {
      if (held && frame().kind === 'homeVfo') { setScreen('homeVfo'); vfoSweep = true; notice = 'Barrido de banda simulado.'; }
      else if (held && frame().kind === 'homeChannel') notice = 'Escuchar entrada del repetidor (simulado).';
      else if ((frame().kind === 'homeChannel' ? currentChannel() : sample.vfo).mode === 'C4FM') { setScreen('wiresX'); notice = 'WIRES-X de muestra.'; }
      else { hashCount = Math.min(3, hashCount + 1); notice = `Entrada DMR: ${'#'.repeat(hashCount)}`; }
      render(); return;
    }
    if (/^[0-9]$/.test(key)) {
      if (held && key === '0') { notice = 'Silencio simulado.'; render(); return; }
      if (quickSlotPending) { quickSlotPending = false; activateQuickSlot(Number(key) || 1); return; }
      pendingDigits += key; notice = `Entrada: ${pendingDigits}`; updateControls(); render(); return;
    }
    if (hashCount >= 3 && ['up', 'down'].includes(key)) { contactIndex = (contactIndex + (key === 'up' ? -1 : 1) + sample.contacts.length) % Math.max(1, sample.contacts.length); notice = `Contacto: ${sample.contacts[contactIndex] || 'TG 214'}.`; render(); return; }
    if (held && key === 'up') { navigate('scan'); return; }
    if (['up', 'down', 'left', 'right'].includes(key)) { navigate(key); return; }
    render();
  }
  function navigate(action) {
    const current = frame(), list = entries(current.kind);
    if (action === 'home') { stack.splice(0, stack.length, { kind: 'homeChannel', index: 0 }); showChannelDetails = false; }
    else if (action === 'vfo') { stack.splice(0, stack.length, { kind: 'homeVfo', index: 0 }); vfoSweep = false; }
    else if (action === 'details') { stack.splice(0, stack.length, { kind: 'homeChannel', index: 0 }); showChannelDetails = !showChannelDetails; }
    else if (action === 'scan') { scanning = !scanning; notice = scanning ? 'Escaneo simulado activo.' : 'Escaneo detenido.'; }
    else if (action === 'power') { adjustPower(1); }
    else if (action === 'sweep') { stack.splice(0, stack.length, { kind: 'homeVfo', index: 0 }); vfoSweep = !vfoSweep; }
    else if (action === 'back') { if (stack.length > 1) stack.pop(); else if (current.kind !== 'homeChannel') stack.splice(0, 1, { kind: 'homeChannel', index: 0 }); else showChannelDetails = false; }
    else if (action === 'up' || action === 'down') {
      const delta = action === 'up' ? -1 : 1;
      if (current.kind === 'homeChannel') chooseChannel(delta);
      else if (current.kind === 'homeVfo' && !vfoSweep) tuneVfo(delta);
      else if (current.kind === 'squelch') { squelch = Math.max(0, Math.min(100, squelch + delta * 5)); notice = `Squelch: ${squelch}%.`; }
      else if (list.length) current.index = (current.index + delta + list.length) % list.length;
    } else if (action === 'left' || action === 'right') {
      if (current.kind === 'homeVfo') vfoTxFocus = action === 'right';
      else { const item = list[current.index]; if (item?.setting) { const choices = optionExample(item.field, current.kind), key = `${current.kind}:${item.field}`; optionValues[key] = ((optionValues[key] || 0) + (action === 'left' ? -1 : 1) + choices.length) % choices.length; } }
    } else if (action === 'enter') {
      if (current.kind === 'homeChannel' || current.kind === 'homeVfo') stack.push({ kind: 'main', index: 0 });
      else if (list.length) {
        const item = list[current.index];
        if (item.zone) { sample.zone = item.zone; channelIndex = currentZoneChannels()[0].index; stack.splice(0, stack.length, { kind: 'homeChannel', index: 0 }); saveSamples(); }
        else if (item.lang) { language = item.lang; document.getElementById('language').value = language; if (stack.length > 1) stack.pop(); else stack.splice(0, 1, { kind: 'homeChannel', index: 0 }); }
        else if (item.theme) { theme = item.theme; document.getElementById('theme').value = theme; stack.push({ kind: 'themeItems', index: 0 }); }
        else if (item.action) { navigate(item.action); return; }
        else if (item.slot) { activateQuickSlot(item.slot); return; }
        else if (item.next) stack.push({ kind: item.next, index: 0, label: label(item) });
      }
    }
    render();
  }

  function buildEditor() {
    editor.replaceChildren();
    const heading = document.createElement('label'); heading.textContent = 'Memoria de ejemplo'; editor.append(heading);
    const channelPicker = document.createElement('select');
    sample.channels.forEach((item, index) => channelPicker.add(new Option(`${index + 1}. ${item.name}`, String(index))));
    channelPicker.value = String(channelIndex);
    channelPicker.addEventListener('change', () => { channelIndex = Number(channelPicker.value); sample.zone = currentChannel().zone; saveSamples(); buildEditor(); render(); });
    editor.append(channelPicker);
    const grid = document.createElement('div'); grid.className = 'field-grid'; editor.append(grid);
    const fields = [
      ['name', 'Nombre', 'text', 'wide'], ['zone', 'Zona', 'text', ''],
      ['mode', 'Modo', 'select', ''], ['rx', 'RX MHz', 'text', ''], ['tx', 'TX MHz', 'text', ''],
      ['contact', 'Contacto', 'text', ''], ['tg', 'TG', 'text', ''], ['ts', 'TS', 'text', ''],
      ['cc', 'CC', 'text', ''], ['tone', 'Tono', 'text', ''], ['power', 'Potencia', 'text', ''],
    ];
    const channel = currentChannel();
    fields.forEach(([key, name, type, span]) => {
      const wrapper = document.createElement('div'); wrapper.className = span;
      const labelElement = document.createElement('label'); labelElement.textContent = name;
      const input = type === 'select' ? document.createElement('select') : document.createElement('input');
      if (type === 'select') ['DMR', 'FM'].forEach(mode => input.add(new Option(mode, mode)));
      input.value = channel[key] || '';
      input.addEventListener('input', () => { channel[key] = input.value; if (key === 'zone') sample.zone = input.value; saveSamples(); render(); });
      input.addEventListener('change', () => { if (key === 'name' || key === 'zone') buildEditor(); });
      wrapper.append(labelElement, input); grid.append(wrapper);
    });
    const actions = document.createElement('div'); actions.className = 'editor-actions';
    const add = document.createElement('button'); add.className = 'key'; add.textContent = 'Añadir memoria';
    add.addEventListener('click', () => { sample.channels.push({ ...currentChannel(), name: 'Canal nuevo', zone: sample.zone }); channelIndex = sample.channels.length - 1; saveSamples(); buildEditor(); render(); });
    const remove = document.createElement('button'); remove.className = 'key'; remove.textContent = 'Quitar memoria';
    remove.addEventListener('click', () => { if (sample.channels.length < 2) return; sample.channels.splice(channelIndex, 1); channelIndex = Math.min(channelIndex, sample.channels.length - 1); sample.zone = currentChannel().zone; saveSamples(); buildEditor(); render(); });
    actions.append(add, remove); editor.append(actions);
    const vfoTitle = document.createElement('label'); vfoTitle.textContent = 'VFO y señal'; editor.append(vfoTitle);
    const vfoGrid = document.createElement('div'); vfoGrid.className = 'field-grid'; editor.append(vfoGrid);
    [['rx', 'VFO RX MHz'], ['tx', 'VFO TX MHz']].forEach(([key, name]) => {
      const wrapper = document.createElement('div'); const labelElement = document.createElement('label'); labelElement.textContent = name;
      const input = document.createElement('input'); input.value = sample.vfo[key];
      input.addEventListener('input', () => { sample.vfo[key] = input.value; saveSamples(); render(); });
      wrapper.append(labelElement, input); vfoGrid.append(wrapper);
    });
    [['battery', 'Batería %', 100], ['signal', 'Señal S', 9]].forEach(([key, name, max]) => {
      const wrapper = document.createElement('div'); const labelElement = document.createElement('label'); labelElement.textContent = name;
      const input = document.createElement('input'); input.type = 'range'; input.min = '0'; input.max = String(max); input.value = sample[key];
      input.addEventListener('input', () => { sample[key] = input.value; saveSamples(); render(); });
      wrapper.append(labelElement, input); vfoGrid.append(wrapper);
    });
    const note = document.createElement('p'); note.className = 'mini'; note.textContent = 'Datos locales de prueba. Se guardan en este navegador; no se escriben en el codeplug ni en el firmware.'; editor.append(note);
    const more = document.createElement('details');
    const summary = document.createElement('summary'); summary.textContent = 'GPS, satélite y listas de ejemplo'; more.append(summary);
    const moreGrid = document.createElement('div'); moreGrid.className = 'field-grid'; more.append(moreGrid);
    [
      ['gps', 'lat', 'Latitud'], ['gps', 'lon', 'Longitud'],
      ['gps', 'altitude', 'Altitud m'], ['gps', 'speed', 'Velocidad km/h'],
      ['gps', 'satellites', 'Satélites GPS'], ['satellite', 'name', 'Nombre satélite'],
      ['satellite', 'aos', 'AOS'], ['satellite', 'rx', 'Sat RX MHz'],
      ['satellite', 'tx', 'Sat TX MHz'],
    ].forEach(([group, key, name]) => {
      const wrapper = document.createElement('div');
      const labelElement = document.createElement('label'); labelElement.textContent = name;
      const input = document.createElement('input'); input.value = sample[group][key];
      input.addEventListener('input', () => { sample[group][key] = input.value; saveSamples(); render(); });
      wrapper.append(labelElement, input); moreGrid.append(wrapper);
    });
    [['contacts', 'Contactos DMR'], ['heard', 'Escuchados']].forEach(([key, name]) => {
      const labelElement = document.createElement('label'); labelElement.textContent = name;
      const input = document.createElement('textarea'); input.value = sample[key].join('\n');
      input.addEventListener('input', () => { sample[key] = input.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean); saveSamples(); render(); });
      more.append(labelElement, input);
    });
    editor.append(more);
  }

  document.querySelectorAll('[data-key]').forEach(button => button.addEventListener('click', () => physicalKey(button.dataset.key)));
  volumeLevel.addEventListener('input', () => {
    sample.volume = Number(volumeLevel.value);
    volumeValue.value = `${sample.volume}%`;
    notice = `Volumen: ${sample.volume}%.`;
    saveSamples(); render();
  });
  window.addEventListener('pageshow', () => {
    requestAnimationFrame(() => {
      volumeLevel.value = String(sample.volume);
      volumeValue.value = `${sample.volume}%`;
    });
  });
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => { armedModifier = null; pendingDigits = ''; hashCount = 0; quickSlotPending = false; navigate(button.dataset.action); }));
  document.getElementById('hold-key').addEventListener('click', () => { longNext = !longNext; updateControls(); });
  const helpDialog = document.getElementById('help-dialog');
  document.getElementById('show-help').addEventListener('click', () => helpDialog.showModal());
  document.getElementById('close-help').addEventListener('click', () => helpDialog.close());
  helpDialog.addEventListener('click', event => { if (event.target === helpDialog) helpDialog.close(); });
  document.addEventListener('keydown', event => {
    if (helpDialog.open) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
    if (event.key.toLowerCase() === 'l' && !event.repeat) { event.preventDefault(); longNext = !longNext; updateControls(); return; }
    const key = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'green', Escape: 'red', Backspace: 'red', F1: 'sk1', F2: 'sk2', ' ': 'ptt', '*': 'star', '#': 'hash' }[event.key] || (/^[0-9]$/.test(event.key) ? event.key : null);
    if (key && !event.repeat) { event.preventDefault(); physicalKey(key); }
  });
  canvas.addEventListener('click', event => { const y = (event.clientY - canvas.getBoundingClientRect().top) * 128 / canvas.getBoundingClientRect().height; const row = rows.find(item => y >= item.top && y < item.bottom); if (row) { frame().index = row.index; render(); } });
  canvas.addEventListener('dblclick', event => { event.preventDefault(); physicalKey('green'); });
  screenChoice.addEventListener('change', () => {
    const choice = screenChoice.value;
    showChannelDetails = choice === 'homeDetails'; vfoSweep = choice === 'sweep';
    stack.splice(0, stack.length, { kind: choice === 'homeDetails' ? 'homeChannel' : choice === 'sweep' ? 'homeVfo' : choice, index: 0 });
    render();
  });
  document.getElementById('language').addEventListener('change', event => { language = event.target.value; render(); });
  document.getElementById('theme').addEventListener('change', event => { theme = event.target.value; render(); });
  document.getElementById('save').addEventListener('click', () => { const link = document.createElement('a'); link.download = `opengd77-rt3s-${frame().kind}.png`; link.href = canvas.toDataURL('image/png'); link.click(); });
  const sourceForm = document.getElementById('source-form');
  const sourcePath = document.getElementById('source-path');
  const sourceStatus = document.getElementById('source-status');
  const loadSource = document.getElementById('load-source');
  const localServer = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname);
  if (localServer) {
    fetch('/__source', { cache: 'no-store' })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(data => {
        if (data.path) {
          if (!sourcePath.value.trim()) sourcePath.value = data.path;
          sourceStatus.textContent = `Código cargado: ${data.path}`;
        } else sourceStatus.textContent = 'Usando el data.js actual. Escribe una ruta para cargar otra versión.';
      })
      .catch(() => {
        sourceStatus.textContent = 'No se pudo consultar el servidor local. Comprueba que ejecutaste py -3 serve.py.';
        sourceStatus.classList.add('source-error');
      });
  }
  sourceForm.addEventListener('submit', async event => {
    event.preventDefault();
    const path = sourcePath.value.trim().replace(/^"(.*)"$/, '$1');
    const showError = message => {
      sourceStatus.textContent = message;
      sourceStatus.classList.add('source-error');
      alert(message);
    };
    if (!localServer) { showError('Para cargar otra versión, ejecuta py -3 serve.py en la carpeta del simulador y abre http://127.0.0.1:8765/.'); return; }
    if (!path) { showError('Escribe la ruta de la raíz del repositorio o de MDUV380_firmware\\application.'); return; }
    loadSource.disabled = true;
    sourceStatus.classList.remove('source-error');
    sourceStatus.textContent = 'Comprobando carpeta y cargando versión…';
    try {
      const response = await fetch('/__source', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo cargar el código fuente.');
      sourcePath.value = data.path;
      sourceStatus.textContent = `Código cargado: ${data.path}`;
      location.reload();
    } catch (error) {
      showError(error instanceof TypeError ? 'No se pudo conectar al servidor local. Comprueba que ejecutaste py -3 serve.py.' : error.message);
    } finally {
      loadSource.disabled = false;
    }
  });
  buildEditor(); render();
})();
