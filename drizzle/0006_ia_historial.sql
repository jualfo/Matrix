ALTER TABLE `ai_conversations` ADD `source` enum('matrix','claude_ai','chatgpt','gemini') DEFAULT 'matrix' NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_conversations` ADD `external_id` varchar(80);--> statement-breakpoint
ALTER TABLE `ai_conversations` ADD CONSTRAINT `ai_conv_ext_uq` UNIQUE(`user_id`,`external_id`);