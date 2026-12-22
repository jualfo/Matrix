CREATE TABLE `finance_accounts` (
	`id` varchar(26) NOT NULL,
	`name` varchar(80) NOT NULL,
	`kind` enum('bank','credit','debit','cash','wallet') NOT NULL DEFAULT 'bank',
	`institution` varchar(80),
	`last4` varchar(4),
	`scope` enum('business','personal','shared') NOT NULL DEFAULT 'shared',
	`owner` varchar(60),
	`currency` enum('DOP','USD') NOT NULL DEFAULT 'DOP',
	`opening_balance` decimal(14,2) NOT NULL DEFAULT 0,
	`credit_limit` decimal(14,2),
	`closing_day` int,
	`due_day` int,
	`color` varchar(16) NOT NULL DEFAULT '#1e293b',
	`archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `finance_accounts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `finance_entries` ADD `scope` enum('business','personal') DEFAULT 'business' NOT NULL;--> statement-breakpoint
ALTER TABLE `finance_entries` ADD `account_id` varchar(26);--> statement-breakpoint
ALTER TABLE `finance_entries` ADD `person` varchar(60);--> statement-breakpoint
ALTER TABLE `finance_entries` ADD `receipt_file_id` varchar(26);--> statement-breakpoint
ALTER TABLE `projects` ADD `server_id` varchar(26);--> statement-breakpoint
ALTER TABLE `projects` ADD `server_path` varchar(500);--> statement-breakpoint
ALTER TABLE `users` ADD `onboarded_at` datetime;--> statement-breakpoint
CREATE INDEX `finance_scope_idx` ON `finance_entries` (`scope`,`date`);