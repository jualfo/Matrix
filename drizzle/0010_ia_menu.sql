ALTER TABLE `ai_conversations` ADD `unread` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_conversations` ADD `section` varchar(60);--> statement-breakpoint
ALTER TABLE `ai_conversations` ADD `archived_at` datetime;