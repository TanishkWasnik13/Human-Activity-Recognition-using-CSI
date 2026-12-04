USE wifi_har;

ALTER TABLE activity_predictions
  MODIFY activity ENUM(
    'EMPTY', 'LYING', 'SIT', 'SIT-DOWN', 'STAND', 'STAND-UP', 'WALK', 'FALL',
    'NOTHING', 'ROTATION', 'JUMP', 'WAVE', 'LIE-DOWN', 'PICK-UP'
  ) NOT NULL;
