/** Servicios que piden confirmación explícita en el portal (y por MCP). */
export const CRITICAL = new Set([
  "homeassistant.restart",
  "homeassistant.stop",
  "homeassistant.reload_all",
  "hassio.host_reboot",
  "hassio.host_shutdown",
  "lock.unlock",
  "lock.open",
  "alarm_control_panel.alarm_disarm",
  "update.install",
  "backup.restore",
  "recorder.purge",
  "recorder.purge_entities",
  "cover.open_cover",
  "valve.open_valve",
]);

/** Servicios de uso diario que no se apuntan en la actividad (serían ruido). */
export const NOISY = new Set(["turn_on", "turn_off", "toggle", "volume_set", "volume_mute", "media_play_pause", "media_play", "media_pause", "media_next_track", "media_previous_track", "set_percentage", "select_option", "set_value", "press", "get_items", "get_forecasts"]);

/** Dominios que se pueden encender/apagar con un toque. */
export const TOGGLEABLE = new Set(["light", "switch", "fan", "input_boolean", "automation", "siren", "humidifier", "remote", "media_player", "climate", "water_heater"]);
