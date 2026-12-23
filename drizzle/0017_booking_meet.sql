ALTER TABLE `booking_types` ADD `meet` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `meet_url` varchar(300);