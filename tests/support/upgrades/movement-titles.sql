INSERT INTO `accounts` (`id`, `emoji`, `name`, `type`, `currency`, `opening_amount`, `opening_date`, `created_at`, `updated_at`) VALUES
	('a001', '👛', 'Wallet', 'cash', 'USD', 12050, '2026-01-05', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('a002', '🏦', 'Savings', 'savings', 'USD', 0, '2026-01-05', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `categories` (`id`, `emoji`, `name`, `archived`, `created_at`, `updated_at`, `group_id`) VALUES
	('c001', '🚕', 'Rideshare', 0, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z', 'y6v7');
--> statement-breakpoint
INSERT INTO `tags` (`name`, `created_at`, `updated_at`) VALUES
	('trip:lima-2026', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `movements` (`id`, `account_id`, `date`, `payee`, `amount`, `category_id`, `transfer`, `note`, `created_at`, `updated_at`) VALUES
	('m001', 'a001', '2026-11-20', 'Uber', -1250, 'c001', NULL, 'airport', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m002', 'a001', '2026-11-21', 'To Savings', -1000, NULL, 'b3a1c0de-0000-4000-8000-000000000001', NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m003', 'a002', '2026-11-21', 'From Wallet', 1000, NULL, 'b3a1c0de-0000-4000-8000-000000000001', NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `movement_tags` (`movement_id`, `tag`) VALUES
	('m001', 'trip:lima-2026');
