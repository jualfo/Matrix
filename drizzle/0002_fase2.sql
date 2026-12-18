CREATE TABLE `alerts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`severity` enum('info','warning','critical') NOT NULL DEFAULT 'info',
	`title` varchar(200) NOT NULL,
	`body` text,
	`href` varchar(300),
	`dedupe_key` varchar(160),
	`read_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`id` varchar(26) NOT NULL,
	`name` varchar(150) NOT NULL,
	`rnc` varchar(11),
	`kind` enum('company','person','foreign','government') NOT NULL DEFAULT 'company',
	`email` varchar(255),
	`cc_emails` varchar(500),
	`phone` varchar(40),
	`address` varchar(255),
	`contact_name` varchar(120),
	`currency` enum('DOP','USD') NOT NULL DEFAULT 'DOP',
	`withholds` boolean NOT NULL DEFAULT false,
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `clients_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `domains` (
	`id` varchar(26) NOT NULL,
	`name` varchar(253) NOT NULL,
	`registrar` varchar(80),
	`expires_at` date,
	`project_id` varchar(26),
	`server_id` varchar(26),
	`notes` text,
	`ssl_issuer` varchar(160),
	`ssl_expires_at` datetime,
	`ssl_error` varchar(300),
	`dns_snapshot` json,
	`last_check_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `domains_id` PRIMARY KEY(`id`),
	CONSTRAINT `domains_name_uq` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `ecf_sequences` (
	`id` varchar(26) NOT NULL,
	`type` enum('31','32','33','34','41','43','44','45','46','47') NOT NULL,
	`next_number` bigint NOT NULL,
	`end_number` bigint NOT NULL,
	`expires_at` date NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ecf_sequences_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` varchar(26) NOT NULL,
	`owner_id` varchar(26) NOT NULL,
	`project_id` varchar(26),
	`title` varchar(200) NOT NULL,
	`starts_at` datetime NOT NULL,
	`ends_at` datetime NOT NULL,
	`all_day` boolean NOT NULL DEFAULT false,
	`location` varchar(255),
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `integrations` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`provider` enum('google','github') NOT NULL,
	`account` varchar(255) NOT NULL,
	`scopes` text NOT NULL,
	`access_token` text NOT NULL,
	`refresh_token` text,
	`expires_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `integrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `integrations_user_provider_account_uq` UNIQUE(`user_id`,`provider`,`account`)
);
--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` varchar(26) NOT NULL,
	`email` varchar(255) NOT NULL,
	`role` enum('owner','admin','editor','viewer') NOT NULL DEFAULT 'viewer',
	`invited_by` varchar(26) NOT NULL,
	`accepted_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `invitations_id` PRIMARY KEY(`id`),
	CONSTRAINT `invitations_email_uq` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `invoice_lines` (
	`id` varchar(26) NOT NULL,
	`invoice_id` varchar(26) NOT NULL,
	`position` int NOT NULL,
	`description` varchar(500) NOT NULL,
	`kind` enum('service','good') NOT NULL DEFAULT 'service',
	`quantity` decimal(12,2) NOT NULL DEFAULT 1,
	`unit_price` decimal(14,2) NOT NULL DEFAULT 0,
	`discount` decimal(14,2) NOT NULL DEFAULT 0,
	`itbis_rate` int NOT NULL DEFAULT 18,
	CONSTRAINT `invoice_lines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` varchar(26) NOT NULL,
	`number` int NOT NULL,
	`kind` enum('invoice','quote') NOT NULL DEFAULT 'invoice',
	`client_id` varchar(26) NOT NULL,
	`project_id` varchar(26),
	`status` enum('draft','issued','paid','void') NOT NULL DEFAULT 'draft',
	`issue_date` date NOT NULL,
	`due_date` date,
	`currency` enum('DOP','USD') NOT NULL DEFAULT 'DOP',
	`exchange_rate` decimal(10,4) NOT NULL DEFAULT 1,
	`subtotal` decimal(14,2) NOT NULL DEFAULT 0,
	`discount_total` decimal(14,2) NOT NULL DEFAULT 0,
	`itbis_total` decimal(14,2) NOT NULL DEFAULT 0,
	`itbis_withheld` decimal(14,2) NOT NULL DEFAULT 0,
	`isr_withheld` decimal(14,2) NOT NULL DEFAULT 0,
	`total` decimal(14,2) NOT NULL DEFAULT 0,
	`amount_paid` decimal(14,2) NOT NULL DEFAULT 0,
	`notes` text,
	`terms` text,
	`payment_info` text,
	`reminders` boolean NOT NULL DEFAULT true,
	`last_reminder_at` datetime,
	`sent_at` datetime,
	`ecf_type` enum('31','32','33','34','41','43','44','45','46','47'),
	`encf` varchar(13),
	`ecf_status` enum('none','pending','sent','accepted','conditional','rejected','error') NOT NULL DEFAULT 'none',
	`track_id` varchar(80),
	`ecf_messages` json,
	`security_code` varchar(6),
	`signed_at` varchar(19),
	`sequence_expires_at` date,
	`signed_xml` mediumtext,
	`qr_url` varchar(600),
	`reference_id` varchar(26),
	`modification_code` varchar(1),
	`modification_reason` varchar(90),
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `invoices_kind_number_uq` UNIQUE(`kind`,`number`),
	CONSTRAINT `invoices_encf_uq` UNIQUE(`encf`)
);
--> statement-breakpoint
CREATE TABLE `mail_accounts` (
	`id` varchar(26) NOT NULL,
	`owner_id` varchar(26) NOT NULL,
	`kind` enum('gmail','imap') NOT NULL,
	`label` varchar(80) NOT NULL,
	`email` varchar(255) NOT NULL,
	`color` varchar(16) NOT NULL DEFAULT '#3b82f6',
	`integration_id` varchar(26),
	`imap_host` varchar(160),
	`imap_port` int,
	`smtp_host` varchar(160),
	`smtp_port` int,
	`username` varchar(255),
	`password` text,
	`signature` text,
	`is_default` boolean NOT NULL DEFAULT false,
	`last_error` varchar(300),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `mail_accounts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `monitor_checks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`monitor_id` varchar(26) NOT NULL,
	`ok` boolean NOT NULL,
	`status_code` int,
	`latency_ms` int,
	`error` varchar(300),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `monitor_checks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `monitors` (
	`id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`kind` enum('http','tcp','ssl') NOT NULL DEFAULT 'http',
	`target` varchar(500) NOT NULL,
	`interval_sec` int NOT NULL DEFAULT 300,
	`expect_status` int,
	`keyword` varchar(120),
	`project_id` varchar(26),
	`server_id` varchar(26),
	`enabled` boolean NOT NULL DEFAULT true,
	`status` enum('up','down','unknown') NOT NULL DEFAULT 'unknown',
	`consecutive_failures` int NOT NULL DEFAULT 0,
	`last_check_at` datetime,
	`last_latency_ms` int,
	`last_error` varchar(300),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `monitors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` varchar(26) NOT NULL,
	`invoice_id` varchar(26) NOT NULL,
	`amount` decimal(14,2) NOT NULL DEFAULT 0,
	`paid_on` date NOT NULL,
	`method` varchar(40) NOT NULL DEFAULT 'transferencia',
	`reference` varchar(120),
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `project_members` (
	`project_id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`role` varchar(60) NOT NULL DEFAULT 'Colaborador',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `project_members_project_id_user_id_pk` PRIMARY KEY(`project_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `servers` (
	`id` varchar(26) NOT NULL,
	`name` varchar(120) NOT NULL,
	`provider` varchar(80),
	`host` varchar(255) NOT NULL,
	`port` int NOT NULL DEFAULT 22,
	`username` varchar(80) NOT NULL DEFAULT 'root',
	`auth_method` enum('password','key') NOT NULL DEFAULT 'key',
	`vault_item_id` varchar(26),
	`os` varchar(80),
	`panel_url` varchar(300),
	`host_fingerprint` varchar(120),
	`notes` text,
	`tags` json NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `servers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `terminal_commands` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`session_id` varchar(26) NOT NULL,
	`command` text NOT NULL,
	`blocked` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `terminal_commands_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `terminal_sessions` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`server_id` varchar(26) NOT NULL,
	`ticket_hash` varchar(64) NOT NULL,
	`ticket_expires_at` datetime NOT NULL,
	`ip` varchar(64),
	`started_at` datetime,
	`ended_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `terminal_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `terminal_ticket_uq` UNIQUE(`ticket_hash`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `client_id` varchar(26);--> statement-breakpoint
CREATE INDEX `alerts_created_idx` ON `alerts` (`created_at`);--> statement-breakpoint
CREATE INDEX `alerts_dedupe_idx` ON `alerts` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `ecf_seq_type_idx` ON `ecf_sequences` (`type`,`active`);--> statement-breakpoint
CREATE INDEX `events_range_idx` ON `events` (`starts_at`);--> statement-breakpoint
CREATE INDEX `lines_invoice_idx` ON `invoice_lines` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoices_client_idx` ON `invoices` (`client_id`);--> statement-breakpoint
CREATE INDEX `invoices_project_idx` ON `invoices` (`project_id`);--> statement-breakpoint
CREATE INDEX `checks_monitor_idx` ON `monitor_checks` (`monitor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `payments_invoice_idx` ON `payments` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `terminal_cmd_session_idx` ON `terminal_commands` (`session_id`);--> statement-breakpoint
CREATE INDEX `terminal_server_idx` ON `terminal_sessions` (`server_id`);