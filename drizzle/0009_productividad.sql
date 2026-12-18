ALTER TABLE `tasks` ADD `parent_id` varchar(26);--> statement-breakpoint
ALTER TABLE `tasks` ADD `start_date` date;--> statement-breakpoint
ALTER TABLE `tasks` ADD `estimate_hours` decimal(5,1);--> statement-breakpoint
ALTER TABLE `tasks` ADD `scheduled_event_id` varchar(200);--> statement-breakpoint
ALTER TABLE `tasks` ADD `scheduled_at` datetime;--> statement-breakpoint
CREATE INDEX `tasks_parent_idx` ON `tasks` (`parent_id`);