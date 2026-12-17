CREATE TABLE `activity_log` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`actor_id` varchar(26),
	`verb` varchar(60) NOT NULL,
	`entity_type` varchar(40) NOT NULL,
	`entity_id` varchar(64),
	`project_id` varchar(26),
	`summary` varchar(300) NOT NULL,
	`meta` json,
	`ip` varchar(64),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `activity_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `backup_codes` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`code_hash` varchar(64) NOT NULL,
	`used_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `backup_codes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `milestones` (
	`id` varchar(26) NOT NULL,
	`project_id` varchar(26) NOT NULL,
	`name` varchar(160) NOT NULL,
	`due_date` date,
	`done` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `milestones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `oauth_accounts` (
	`provider` enum('google','github') NOT NULL,
	`provider_user_id` varchar(191) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`email` varchar(255),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `oauth_accounts_provider_provider_user_id_pk` PRIMARY KEY(`provider`,`provider_user_id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` varchar(26) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`key` varchar(8) NOT NULL,
	`name` varchar(120) NOT NULL,
	`client` varchar(120),
	`description` text,
	`color` varchar(16) NOT NULL DEFAULT '#22c55e',
	`status` enum('active','paused','done','archived') NOT NULL DEFAULT 'active',
	`due_date` date,
	`repo` varchar(160),
	`domain` varchar(160),
	`server` varchar(120),
	`task_counter` int NOT NULL DEFAULT 0,
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `projects_slug_uq` UNIQUE(`slug`),
	CONSTRAINT `projects_key_uq` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`expires_at` datetime NOT NULL,
	`two_factor_verified_at` datetime,
	`ip` varchar(64),
	`user_agent` varchar(300),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`scope` enum('user','workspace') NOT NULL,
	`owner_id` varchar(26) NOT NULL,
	`key` varchar(80) NOT NULL,
	`value` json NOT NULL,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `settings_scope_owner_id_key_pk` PRIMARY KEY(`scope`,`owner_id`,`key`)
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` varchar(26) NOT NULL,
	`project_id` varchar(26) NOT NULL,
	`number` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`status` enum('todo','doing','review','done') NOT NULL DEFAULT 'todo',
	`priority` enum('low','medium','high','urgent') NOT NULL DEFAULT 'medium',
	`position` double NOT NULL DEFAULT 0,
	`assignee_id` varchar(26),
	`due_date` date,
	`labels` json NOT NULL,
	`completed_at` datetime,
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`),
	CONSTRAINT `tasks_project_number_uq` UNIQUE(`project_id`,`number`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(26) NOT NULL,
	`email` varchar(255) NOT NULL,
	`name` varchar(120) NOT NULL,
	`image` varchar(500),
	`role` enum('owner','admin','editor','viewer') NOT NULL DEFAULT 'viewer',
	`totp_key` text,
	`totp_enabled` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `vault_items` (
	`id` varchar(26) NOT NULL,
	`owner_id` varchar(26) NOT NULL,
	`project_id` varchar(26),
	`kind` enum('password','api_key','ssh_key','server','note') NOT NULL,
	`name` varchar(160) NOT NULL,
	`username` varchar(255),
	`url` varchar(500),
	`secret` text NOT NULL,
	`notes` text,
	`tags` json NOT NULL,
	`last_revealed_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `vault_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `activity_created_idx` ON `activity_log` (`created_at`);--> statement-breakpoint
CREATE INDEX `activity_project_idx` ON `activity_log` (`project_id`);--> statement-breakpoint
CREATE INDEX `activity_entity_idx` ON `activity_log` (`entity_type`);--> statement-breakpoint
CREATE INDEX `backup_user_idx` ON `backup_codes` (`user_id`);--> statement-breakpoint
CREATE INDEX `milestones_project_idx` ON `milestones` (`project_id`);--> statement-breakpoint
CREATE INDEX `oauth_user_idx` ON `oauth_accounts` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `tasks_project_status_idx` ON `tasks` (`project_id`,`status`,`position`);--> statement-breakpoint
CREATE INDEX `vault_owner_idx` ON `vault_items` (`owner_id`);--> statement-breakpoint
CREATE INDEX `vault_project_idx` ON `vault_items` (`project_id`);