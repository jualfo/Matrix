CREATE TABLE `file_requests` (
	`id` varchar(26) NOT NULL,
	`project_id` varchar(26) NOT NULL,
	`title` varchar(200) NOT NULL,
	`message` text,
	`items` json NOT NULL,
	`recipient_name` varchar(150),
	`recipient_email` varchar(255),
	`folder` varchar(200) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`token_sealed` text NOT NULL,
	`status` enum('open','completed','closed') NOT NULL DEFAULT 'open',
	`expires_at` datetime NOT NULL,
	`created_by` varchar(26) NOT NULL,
	`sent_at` datetime,
	`viewed_at` datetime,
	`last_upload_at` datetime,
	`completed_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `file_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `file_requests_token` UNIQUE(`token_hash`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `files` ADD `request_id` varchar(26);--> statement-breakpoint
ALTER TABLE `files` ADD `request_item` varchar(200);--> statement-breakpoint
CREATE INDEX `file_requests_project` ON `file_requests` (`project_id`);--> statement-breakpoint
CREATE INDEX `files_request_idx` ON `files` (`request_id`);