INSERT INTO `accounts` (`id`, `emoji`, `name`, `type`, `currency`, `opening_amount`, `opening_date`, `created_at`, `updated_at`) VALUES
	('a001', '📈', 'Broker', 'savings', 'USD', 500000, '2026-01-05', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('a002', '🏦', 'Savings', 'savings', 'USD', 0, '2026-01-05', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `categories` (`id`, `emoji`, `name`, `archived`, `created_at`, `updated_at`, `group_id`) VALUES
	('c001', '🚕', 'Rideshare', 0, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z', 'y6v7');
--> statement-breakpoint
INSERT INTO `titles` (`symbol`, `created_at`, `updated_at`) VALUES
	('VTI', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('BTC', '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
--> statement-breakpoint
INSERT INTO `movements` (`id`, `account_id`, `date`, `payee`, `amount`, `category_id`, `transfer`, `title`, `units`, `note`, `created_at`, `updated_at`) VALUES
	('m001', 'a001', '2026-11-20', 'VTI', -60000, NULL, NULL, 'VTI', 200000000, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m002', 'a001', '2026-11-21', 'VTI', 32000, NULL, NULL, 'VTI', -100000000, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m003', 'a001', '2026-11-22', 'BTC', -1200, NULL, NULL, 'BTC', 12345, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m004', 'a001', '2026-11-23', 'BTC', -1, NULL, NULL, 'BTC', 1, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m005', 'a001', '2026-11-24', 'Uber', -1250, 'c001', NULL, NULL, NULL, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m006', 'a001', '2026-11-25', 'To Savings', -1000, NULL, 'b3a1c0de-0000-4000-8000-000000000001', NULL, NULL, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z'),
	('m007', 'a002', '2026-11-25', 'From Broker', 1000, NULL, 'b3a1c0de-0000-4000-8000-000000000001', NULL, NULL, NULL, '2026-01-05T10:00:00.000Z', '2026-01-05T10:00:00.000Z');
