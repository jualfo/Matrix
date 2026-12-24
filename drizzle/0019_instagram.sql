CREATE TABLE `ig_contacts` (
	`id` varchar(64) NOT NULL,
	`username` varchar(80),
	`keyword` varchar(20),
	`step` enum('question','name','whatsapp','done','human','stopped') NOT NULL DEFAULT 'human',
	`retries` int NOT NULL DEFAULT 0,
	`answer` text,
	`name` varchar(120),
	`whatsapp` varchar(20),
	`last_inbound_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ig_contacts_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `ig_messages` (
	`id` varchar(26) NOT NULL,
	`contact_id` varchar(64),
	`direction` enum('in','out') NOT NULL,
	`kind` enum('comment','dm') NOT NULL,
	`text` text NOT NULL,
	`external_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
	`error` varchar(500),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ig_messages_id` PRIMARY KEY(`id`),
	CONSTRAINT `ig_messages_external_uq` UNIQUE(`external_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `ig_contacts_updated_idx` ON `ig_contacts` (`updated_at`);--> statement-breakpoint
CREATE INDEX `ig_messages_contact_idx` ON `ig_messages` (`contact_id`,`created_at`);