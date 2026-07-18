CREATE TABLE "invoices" (
	"id" text PRIMARY KEY,
	"full_name" text NOT NULL,
	"subscription_number" text NOT NULL,
	"phone" text NOT NULL,
	"department" text NOT NULL,
	"attachment_key" text NOT NULL,
	"attachment_name" text NOT NULL,
	"attachment_type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"rejection_reason" text,
	"amount_piasters" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
