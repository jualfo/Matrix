CREATE TABLE `market_alerts` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`symbol` varchar(40) NOT NULL,
	`kind` enum('stock','etf','crypto','forex','future') NOT NULL DEFAULT 'stock',
	`op` enum('above','below') NOT NULL,
	`price` decimal(18,6) NOT NULL,
	`note` varchar(200),
	`active` boolean NOT NULL DEFAULT true,
	`triggered_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `market_alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `market_holdings` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`symbol` varchar(40) NOT NULL,
	`kind` enum('stock','etf','crypto','forex','future') NOT NULL DEFAULT 'stock',
	`name` varchar(120),
	`quantity` decimal(20,8) NOT NULL,
	`avg_cost` decimal(18,6) NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`account` varchar(80),
	`notes` varchar(500),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `market_holdings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `market_watchlist` (
	`id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`symbol` varchar(40) NOT NULL,
	`kind` enum('stock','etf','crypto','forex','future') NOT NULL DEFAULT 'stock',
	`name` varchar(120),
	`position` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `market_watchlist_id` PRIMARY KEY(`id`),
	CONSTRAINT `market_watch_uq` UNIQUE(`user_id`,`kind`,`symbol`)
);
