PRAGMA defer_foreign_keys = ON;
--> statement-breakpoint
CREATE TEMP TABLE `old_movements` AS SELECT * FROM `movements`;
--> statement-breakpoint
DROP TABLE `movements`;
--> statement-breakpoint
CREATE TABLE `movements` (
	`seq` integer PRIMARY KEY,
	`id` text NOT NULL UNIQUE,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`payee` text NOT NULL,
	`amount` integer NOT NULL,
	`category_id` text,
	`transfer` text,
	`title` text,
	`units` integer,
	`note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	CONSTRAINT `fk_movements_account_id_accounts_id_fk` FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
	CONSTRAINT `fk_movements_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`),
	CONSTRAINT `fk_movements_title_titles_symbol_fk` FOREIGN KEY (`title`) REFERENCES `titles`(`symbol`),
	CONSTRAINT "movements_id" CHECK("id" IS NOT NULL AND length("id") = 4 AND "id" NOT GLOB '*[^0-9a-hjkmnp-tv-z]*'),
	CONSTRAINT "movements_date" CHECK(date("date") IS "date"),
	CONSTRAINT "movements_payee" CHECK(length(trim("payee")) > 0),
	CONSTRAINT "movements_amount" CHECK("amount" <> 0),
	CONSTRAINT "movements_one_kind" CHECK((("category_id" IS NOT NULL) + ("transfer" IS NOT NULL) + ("title" IS NOT NULL)) = 1),
	CONSTRAINT "movements_units" CHECK(("title" IS NULL) = ("units" IS NULL) AND ("units" IS NULL OR ("units" <> 0 AND ("units" > 0) = ("amount" < 0))))
);
--> statement-breakpoint
INSERT INTO `movements` (`seq`, `id`, `account_id`, `date`, `payee`, `amount`, `category_id`, `transfer`, `title`, `units`, `note`, `created_at`, `updated_at`, `deleted_at`)
	SELECT `seq`, `id`, `account_id`, `date`, `payee`, `amount`, `category_id`, `transfer`, NULL, NULL, `note`, `created_at`, `updated_at`, `deleted_at` FROM `old_movements`;
--> statement-breakpoint
DROP TABLE `old_movements`;
--> statement-breakpoint
CREATE INDEX `movements_account_date` ON `movements` (`account_id`,`date`,`seq`);
