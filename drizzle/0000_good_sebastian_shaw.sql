CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`company` text DEFAULT '' NOT NULL,
	`service_slug` text DEFAULT '' NOT NULL,
	`goal` text DEFAULT '' NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`investment_stage` text DEFAULT '' NOT NULL,
	`monthly_investment_clp` integer DEFAULT 0 NOT NULL,
	`investment_channels` text DEFAULT '' NOT NULL,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`timezone` text DEFAULT 'America/Santiago' NOT NULL,
	`meet_url` text DEFAULT '' NOT NULL,
	`calendar_event_id` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`source` text DEFAULT 'agenda' NOT NULL,
	`diagnostic_slug` text DEFAULT '' NOT NULL,
	`diagnostic_answers` text DEFAULT '' NOT NULL,
	`consent` integer DEFAULT 0 NOT NULL,
	`user_agent` text DEFAULT '' NOT NULL,
	`confirmation_sent_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_start_at_unique` ON `bookings` (`start_at`);--> statement-breakpoint
CREATE INDEX `bookings_created_at_idx` ON `bookings` (`created_at`);--> statement-breakpoint
CREATE TABLE `quotations` (
	`id` text PRIMARY KEY NOT NULL,
	`folio` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`booking_id` text DEFAULT '' NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`company` text DEFAULT '' NOT NULL,
	`service_slug` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`investment_stage` text DEFAULT '' NOT NULL,
	`monthly_investment_clp` integer DEFAULT 0 NOT NULL,
	`investment_channels` text DEFAULT '' NOT NULL,
	`qualifies` integer DEFAULT 0 NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`lines` text DEFAULT '[]' NOT NULL,
	`net_clp` integer DEFAULT 0 NOT NULL,
	`tax_clp` integer DEFAULT 0 NOT NULL,
	`total_clp` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'blocked' NOT NULL,
	`provider_id` text DEFAULT '' NOT NULL,
	`delivery_error` text DEFAULT '' NOT NULL,
	`sent_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotations_folio_unique` ON `quotations` (`folio`);--> statement-breakpoint
CREATE INDEX `quotations_created_at_idx` ON `quotations` (`created_at`);