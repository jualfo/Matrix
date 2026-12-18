CREATE TABLE `ai_conversations` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`title` varchar(200) NOT NULL,
	`provider` enum('claude','codex','gemini') NOT NULL DEFAULT 'claude',
	`model` varchar(80),
	`project_id` varchar(26),
	`use_context` boolean NOT NULL DEFAULT true,
	`pinned` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ai_conversations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_messages` (
	`id` varchar(26) NOT NULL,
	`conversation_id` varchar(26) NOT NULL,
	`role` enum('user','assistant') NOT NULL,
	`content` mediumtext NOT NULL,
	`provider` enum('claude','codex','gemini'),
	`model` varchar(80),
	`input_tokens` int,
	`output_tokens` int,
	`cost_usd` decimal(10,4),
	`duration_ms` int,
	`error` varchar(500),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ai_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_prompts` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`title` varchar(120) NOT NULL,
	`body` text NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ai_prompts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `api_keys` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`prefix` varchar(16) NOT NULL,
	`key_hash` varchar(64) NOT NULL,
	`scope` enum('read','write') NOT NULL DEFAULT 'read',
	`project_id` varchar(26),
	`last_used_at` datetime,
	`revoked_at` datetime,
	`expires_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `api_keys_hash_uq` UNIQUE(`key_hash`)
);
--> statement-breakpoint
CREATE TABLE `api_library` (
	`id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`category` varchar(60),
	`base_url` varchar(300),
	`docs_url` varchar(300),
	`dashboard_url` varchar(300),
	`auth_type` varchar(40),
	`vault_item_id` varchar(26),
	`project_id` varchar(26),
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `api_library_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `booking_types` (
	`id` varchar(26) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`duration_min` int NOT NULL DEFAULT 30,
	`buffer_min` int NOT NULL DEFAULT 10,
	`min_notice_hours` int NOT NULL DEFAULT 4,
	`max_days_ahead` int NOT NULL DEFAULT 30,
	`availability` json NOT NULL,
	`location` varchar(255),
	`color` varchar(16) NOT NULL DEFAULT '#22c55e',
	`integration_id` varchar(26),
	`owner_id` varchar(26) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `booking_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `booking_types_slug_uq` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` varchar(26) NOT NULL,
	`type_id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(255) NOT NULL,
	`phone` varchar(40),
	`notes` text,
	`starts_at` datetime NOT NULL,
	`ends_at` datetime NOT NULL,
	`status` enum('confirmed','cancelled') NOT NULL DEFAULT 'confirmed',
	`cancel_token` varchar(40) NOT NULL,
	`google_event_id` varchar(200),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`),
	CONSTRAINT `bookings_cancel_uq` UNIQUE(`cancel_token`)
);
--> statement-breakpoint
CREATE TABLE `files` (
	`id` varchar(26) NOT NULL,
	`project_id` varchar(26),
	`folder` varchar(200) NOT NULL DEFAULT '',
	`name` varchar(255) NOT NULL,
	`mime_type` varchar(120) NOT NULL,
	`size` bigint NOT NULL,
	`storage_key` varchar(300) NOT NULL,
	`sha256` varchar(64) NOT NULL,
	`uploaded_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `finance_entries` (
	`id` varchar(26) NOT NULL,
	`kind` enum('income','expense') NOT NULL,
	`date` date NOT NULL,
	`description` varchar(300) NOT NULL,
	`category` varchar(60) NOT NULL,
	`amount` decimal(14,2) NOT NULL DEFAULT 0,
	`currency` enum('DOP','USD') NOT NULL DEFAULT 'DOP',
	`exchange_rate` decimal(10,4) NOT NULL DEFAULT 1,
	`supplier_name` varchar(150),
	`supplier_rnc` varchar(11),
	`ncf` varchar(19),
	`itbis` decimal(14,2) NOT NULL DEFAULT 0,
	`expense_type` varchar(2),
	`payment_method` varchar(2),
	`project_id` varchar(26),
	`notes` text,
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `finance_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `goals` (
	`id` varchar(26) NOT NULL,
	`name` varchar(160) NOT NULL,
	`metric` enum('income_month','income_year','billing_month','custom') NOT NULL DEFAULT 'custom',
	`target` decimal(14,2) NOT NULL DEFAULT 0,
	`current` decimal(14,2) NOT NULL DEFAULT 0,
	`due_date` date,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `goals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hook_bins` (
	`id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`token` varchar(40) NOT NULL,
	`response_status` int NOT NULL DEFAULT 200,
	`response_body` text,
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `hook_bins_id` PRIMARY KEY(`id`),
	CONSTRAINT `hook_bins_token_uq` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `hook_requests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`bin_id` varchar(26) NOT NULL,
	`method` varchar(10) NOT NULL,
	`path` varchar(500) NOT NULL,
	`query` text,
	`headers` json NOT NULL,
	`body` mediumtext,
	`ip` varchar(64),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `hook_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `webhook_deliveries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`webhook_id` varchar(26) NOT NULL,
	`event` varchar(60) NOT NULL,
	`payload` json NOT NULL,
	`status_code` int,
	`ok` boolean NOT NULL DEFAULT false,
	`attempts` int NOT NULL DEFAULT 0,
	`response` varchar(1000),
	`duration_ms` int,
	`next_attempt_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `webhook_deliveries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `webhooks` (
	`id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`url` varchar(500) NOT NULL,
	`events` json NOT NULL,
	`secret` text NOT NULL,
	`project_id` varchar(26),
	`enabled` boolean NOT NULL DEFAULT true,
	`failures` int NOT NULL DEFAULT 0,
	`last_delivery_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `webhooks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `ai_conv_user_idx` ON `ai_conversations` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `ai_msg_conv_idx` ON `ai_messages` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ai_msg_created_idx` ON `ai_messages` (`created_at`);--> statement-breakpoint
CREATE INDEX `bookings_time_idx` ON `bookings` (`starts_at`);--> statement-breakpoint
CREATE INDEX `files_project_idx` ON `files` (`project_id`,`folder`);--> statement-breakpoint
CREATE INDEX `finance_date_idx` ON `finance_entries` (`date`);--> statement-breakpoint
CREATE INDEX `finance_kind_idx` ON `finance_entries` (`kind`,`date`);--> statement-breakpoint
CREATE INDEX `hook_requests_bin_idx` ON `hook_requests` (`bin_id`,`id`);--> statement-breakpoint
CREATE INDEX `deliveries_hook_idx` ON `webhook_deliveries` (`webhook_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `deliveries_retry_idx` ON `webhook_deliveries` (`ok`,`next_attempt_at`);