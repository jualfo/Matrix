CREATE TABLE `legal_documents` (
	`id` varchar(26) NOT NULL,
	`number` int NOT NULL,
	`template_id` varchar(26),
	`project_id` varchar(26),
	`client_id` varchar(26),
	`title` varchar(200) NOT NULL,
	`data` json NOT NULL,
	`body` text NOT NULL,
	`status` enum('draft','sent','signed','void') NOT NULL DEFAULT 'draft',
	`signer_name` varchar(150),
	`signer_email` varchar(255),
	`signer_phone` varchar(40),
	`pdf_key` varchar(255),
	`pdf_hash` varchar(64),
	`signed_pdf_key` varchar(255),
	`signed_pdf_hash` varchar(64),
	`sealed` boolean NOT NULL DEFAULT false,
	`sent_at` datetime,
	`expires_at` datetime,
	`signed_at` datetime,
	`voided_at` datetime,
	`created_by` varchar(26) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `legal_documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `legal_documents_number` UNIQUE(`number`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `legal_events` (
	`id` varchar(26) NOT NULL,
	`document_id` varchar(26) NOT NULL,
	`kind` varchar(40) NOT NULL,
	`detail` varchar(500),
	`ip` varchar(64),
	`user_agent` varchar(400),
	`at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `legal_events_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `legal_signatures` (
	`id` varchar(26) NOT NULL,
	`document_id` varchar(26) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`email` varchar(255) NOT NULL,
	`otp_hash` varchar(64),
	`otp_expires_at` datetime,
	`otp_attempts` int NOT NULL DEFAULT 0,
	`otp_sends` int NOT NULL DEFAULT 0,
	`verified_at` datetime,
	`signed_at` datetime,
	`signed_name` varchar(150),
	`ip` varchar(64),
	`user_agent` varchar(400),
	`accepted_text` text,
	`document_hash` varchar(64),
	`expires_at` datetime NOT NULL,
	`revoked_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `legal_signatures_id` PRIMARY KEY(`id`),
	CONSTRAINT `legal_signatures_token` UNIQUE(`token_hash`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `legal_templates` (
	`id` varchar(26) NOT NULL,
	`name` varchar(150) NOT NULL,
	`description` varchar(500),
	`body` text NOT NULL,
	`fields` json NOT NULL,
	`demo` boolean NOT NULL DEFAULT false,
	`active` boolean NOT NULL DEFAULT true,
	`created_by` varchar(26),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `legal_templates_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `legal_documents_project` ON `legal_documents` (`project_id`);--> statement-breakpoint
CREATE INDEX `legal_documents_client` ON `legal_documents` (`client_id`);--> statement-breakpoint
CREATE INDEX `legal_events_document` ON `legal_events` (`document_id`,`at`);--> statement-breakpoint
CREATE INDEX `legal_signatures_document` ON `legal_signatures` (`document_id`);