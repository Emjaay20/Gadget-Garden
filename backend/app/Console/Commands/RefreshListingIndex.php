<?php

namespace App\Console\Commands;

use App\Services\ManufacturerSearch;
use Illuminate\Console\Command;

class RefreshListingIndex extends Command
{
    protected $signature = 'listings:index {--daily : Keep refreshing once per day}';

    protected $description = 'Refresh the local manufacturer catalogue for inventory imports';

    public function handle(ManufacturerSearch $search): int
    {
        do {
            $total = 0;
            foreach (array_keys(ManufacturerSearch::FEEDS) as $feed) {
                try {
                    $count = $search->refresh($feed);
                    $total += $count;
                    $this->line("$feed $count pages");
                } catch (\Throwable) {
                    $this->warn("Could not refresh $feed. Keeping the last usable catalogue.");
                }
            }
            if (! $this->option('daily')) {
                return $total ? self::SUCCESS : self::FAILURE;
            }
            sleep($total ? 86400 : 3600);
        } while (true);
    }
}
