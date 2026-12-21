PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_ops_codes` (
	`year` integer NOT NULL,
	`ops_code` text NOT NULL,
	`description` text NOT NULL,
	`operation` text,
	`monitoring` text,
	`anesthesia` text,
	`funding` text,
	`hygiene` text,
	`aop_115b` integer NOT NULL,
	PRIMARY KEY(`year`, `ops_code`)
);
--> statement-breakpoint
INSERT INTO `__new_ops_codes`("year", "ops_code", "description", "operation", "monitoring", "anesthesia", "funding", "hygiene", "aop_115b") SELECT 2026, "ops_code", "description", "operation", "monitoring", "anesthesia", "funding", "hygiene", "aop_115b" FROM `ops_codes`;--> statement-breakpoint
DROP TABLE `ops_codes`;--> statement-breakpoint
ALTER TABLE `__new_ops_codes` RENAME TO `ops_codes`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `ops_codes_ops_code_idx` ON `ops_codes` (`ops_code`);--> statement-breakpoint
CREATE TABLE `__new_ops_hybrid_codes` (
	`year` integer NOT NULL,
	`ops_code` text NOT NULL,
	`description` text NOT NULL,
	PRIMARY KEY(`year`, `ops_code`)
);
--> statement-breakpoint
INSERT INTO `__new_ops_hybrid_codes`("year", "ops_code", "description") SELECT 2026, "ops_code", "description" FROM `ops_hybrid_codes`;--> statement-breakpoint
DROP TABLE `ops_hybrid_codes`;--> statement-breakpoint
ALTER TABLE `__new_ops_hybrid_codes` RENAME TO `ops_hybrid_codes`;