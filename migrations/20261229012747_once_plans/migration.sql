PRAGMA defer_foreign_keys = ON;
--> statement-breakpoint
CREATE TEMP TABLE `old_plans` AS SELECT * FROM `plans`;
--> statement-breakpoint
DROP TABLE `plans`;
--> statement-breakpoint
CREATE TABLE `plans` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`varies` integer NOT NULL,
	`automatic` integer NOT NULL,
	`aside` integer DEFAULT false NOT NULL,
	`every` integer,
	`day` integer NOT NULL,
	`first` text NOT NULL,
	`notice` integer,
	`note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`ended_at` text,
	CONSTRAINT "plans_id" CHECK("id" IS NOT NULL AND length("id") = 4 AND "id" NOT GLOB '*[^0-9a-hjkmnp-tv-z]*'),
	CONSTRAINT "plans_kind" CHECK("kind" IN ('charge','occasion','income')),
	CONSTRAINT "plans_name" CHECK(length(trim("name")) > 0),
	CONSTRAINT "plans_amount" CHECK("amount" > 0),
	CONSTRAINT "plans_first" CHECK(date("first") IS "first"),
	CONSTRAINT "plans_notice" CHECK("notice" IS NULL OR "notice" BETWEEN 0 AND 28)
);
--> statement-breakpoint
INSERT INTO `plans` (`id`, `kind`, `name`, `amount`, `currency`, `varies`, `automatic`, `aside`, `every`, `day`, `first`, `notice`, `note`, `created_at`, `updated_at`, `ended_at`)
	SELECT `id`, `kind`, `name`, `amount`, `currency`, `varies`, `automatic`, `aside`, `every`, `day`, `first`, `notice`, `note`, `created_at`, `updated_at`, `ended_at` FROM `old_plans`;
--> statement-breakpoint
DROP TABLE `old_plans`;
--> statement-breakpoint
CREATE UNIQUE INDEX `plans_name_unique` ON `plans` (`name`) WHERE "plans"."ended_at" IS NULL;
