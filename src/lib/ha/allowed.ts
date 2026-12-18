/** Dominios que Matrix deja controlar desde la interfaz. */
export const ALLOWED: Record<string, string[]> = {
  light: ["turn_on", "turn_off", "toggle"],
  switch: ["turn_on", "turn_off", "toggle"],
  fan: ["turn_on", "turn_off", "toggle", "set_percentage"],
  input_boolean: ["turn_on", "turn_off", "toggle"],
  media_player: ["turn_on", "turn_off", "media_play_pause", "media_next_track", "media_previous_track", "volume_set", "volume_mute", "play_media", "select_source"],
  climate: ["turn_on", "turn_off", "set_temperature", "set_hvac_mode"],
  cover: ["open_cover", "close_cover", "stop_cover"],
  lock: ["lock", "unlock"],
  scene: ["turn_on"],
  script: ["turn_on"],
  automation: ["turn_on", "turn_off", "trigger"],
  button: ["press"],
  alarm_control_panel: ["alarm_arm_away", "alarm_arm_home", "alarm_disarm"],
  vacuum: ["start", "return_to_base", "stop"],
  remote: ["turn_on", "turn_off", "send_command"],
};

