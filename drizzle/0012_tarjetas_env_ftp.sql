CREATE TABLE `env_variables` (
	`id` varchar(26) NOT NULL,
	`key` varchar(120) NOT NULL,
	`value` text NOT NULL,
	`environments` json NOT NULL,
	`sensitive` boolean NOT NULL DEFAULT true,
	`note` varchar(300),
	`project_ids` json NOT NULL,
	`updated_by` varchar(26),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `env_variables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `finance_transfers` (
	`id` varchar(26) NOT NULL,
	`from_account_id` varchar(26) NOT NULL,
	`to_account_id` varchar(26) NOT NULL,
	`amount` decimal(14,2) NOT NULL DEFAULT 0,
	`amount_to` decimal(14,2),
	`date` date NOT NULL,
	`note` varchar(200),
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `finance_transfers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `finance_accounts` ADD `tracks_money` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `finance_accounts` ADD `network` varchar(20);--> statement-breakpoint
ALTER TABLE `finance_accounts` ADD `card_secret` text;--> statement-breakpoint
ALTER TABLE `finance_accounts` ADD `card_revealed_at` datetime;--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_protocol` enum('ftp','ftps','sftp');--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_host` varchar(255);--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_port` int;--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_user` varchar(120);--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_secret` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_path` varchar(500);--> statement-breakpoint
ALTER TABLE `projects` ADD `ftp_fingerprint` varchar(120);--> statement-breakpoint
CREATE INDEX `env_key_idx` ON `env_variables` (`key`);--> statement-breakpoint
CREATE INDEX `transfer_date_idx` ON `finance_transfers` (`date`);