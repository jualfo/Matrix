CREATE TABLE `dgii_rnc` (
	`rnc` varchar(11) NOT NULL,
	`name` varchar(255) NOT NULL,
	`commercial_name` varchar(255),
	`activity` varchar(160),
	`start_date` varchar(10),
	`status` varchar(30),
	`regime` varchar(30),
	CONSTRAINT `dgii_rnc_rnc` PRIMARY KEY(`rnc`)
);
--> statement-breakpoint
CREATE INDEX `dgii_rnc_name_idx` ON `dgii_rnc` (`name`);
--> statement-breakpoint
ALTER TABLE `dgii_rnc` ADD FULLTEXT INDEX `dgii_rnc_ft` (`name`,`commercial_name`);