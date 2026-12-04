USE wifi_har;

ALTER TABLE activity_predictions
  ADD COLUMN detected_activities JSON NULL,
  ADD COLUMN all_probabilities JSON NULL;
