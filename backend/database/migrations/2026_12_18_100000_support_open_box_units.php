<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $this->conditions("'new','foreign_used','refurbished','open_box'");
        DB::statement('ALTER TABLE product_images ALTER COLUMN path TYPE varchar(2048)');
    }

    public function down(): void
    {
        // Let PostgreSQL reject unsafe rollbacks instead of relabelling inventory.
        $this->conditions("'new','foreign_used','refurbished'");
        DB::statement('ALTER TABLE product_images ALTER COLUMN path TYPE varchar(255)');
    }

    private function conditions(string $allowed): void
    {
        DB::statement("ALTER TABLE product_units DROP CONSTRAINT product_units_condition_check,
            ADD CONSTRAINT product_units_condition_check CHECK (condition IN ($allowed))");
    }
};
