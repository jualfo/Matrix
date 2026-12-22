ALTER TABLE `ai_messages` ADD `rating` enum('up','down');--> statement-breakpoint
ALTER TABLE `ai_messages` ADD `feedback` varchar(600);