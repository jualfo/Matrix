CREATE TABLE `exchange_rates` (
	`day` date NOT NULL,
	`buy` decimal(10,4) NOT NULL,
	`sell` decimal(10,4) NOT NULL,
	`fetched_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `exchange_rates_day` PRIMARY KEY(`day`)
);
--> statement-breakpoint
ALTER TABLE `invoices` ADD `exchange_rate_date` date;