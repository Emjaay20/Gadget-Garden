<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

final class ManufacturerSearch
{
    // Only the offline refresh contacts these fixed URLs. Never follow sitemap links here.
    public const FEEDS = [
        'lenovo' => ['https://www.lenovo.com/sitemap-auto/089-intsitemap-us-en.xml', '/us/en/p/'],
        'apple' => ['https://www.apple.com/sitemap.xml', '/'],
        'samsung' => ['https://www.samsung.com/us/im-sitemap.xml', '/us/'],
        'asus' => ['https://www.asus.com/us/sitemap/us1.xml', '/us/'],
        'dell-1' => ['https://www.dell.com/dhs-product-urls-hreflang-sitemap-0001.xml.gz', '/en-us/shop/'],
        'dell-2' => ['https://www.dell.com/dhs-product-urls-hreflang-sitemap-0002.xml.gz', '/en-us/shop/'],
    ];

    // Discontinued devices can disappear from the current manufacturer sitemaps.
    private const ARCHIVE = [
        'alienwarem16r2' => 'https://www.dell.com/en-us/shop/alienware-m16-laptop/spd/alienware-m16-r2-laptop',
        'alienwarem15r4' => 'https://www.dell.com/en-us/shop/gaming-laptops/spd/alienware-m15-r4-laptop',
        'alienwarex15r1' => 'https://www.dell.com/en-us/shop/laptops/spd/alienware-x15-r1-laptop',
        'alienwarem17r3' => 'https://www.dell.com/support/product-details/en-us/product/alienware-m17-r3-laptop/overview',
        'latitude7420' => 'https://www.dell.com/en-us/shop/dell-laptops/spd/latitude-14-7420-2-in-1-laptop',
        'latitude5420' => 'https://www.dell.com/en-us/shop/latitude-5420-laptop/spd/latitude-5420-laptop',
        'xps139300' => 'https://www.dell.com/en-us/shop/dell-laptops-and-notebooks/spd/xps-13-9300-laptop',
        'xps9300' => 'https://www.dell.com/en-us/shop/dell-laptops-and-notebooks/spd/xps-13-9300-laptop',
        'hpelitebook840g8' => 'https://support.hp.com/us-en/product/product-specs/hp/38216725',
        'hppavilion15' => 'https://www.hp.com/us-en/shop/mdp/laptops/pavilion-15',
        'thinkpadx1carbongen9' => 'https://www.lenovo.com/us/en/p/laptops/thinkpad/thinkpadx1/x1-carbon-gen9/22tp2x1x1c9',
    ];

    private const REVIEWS = [
        'alienwarem16r2' => ['kSDR8-6N37M', 'OfvqpTFNno4'],
    ];

    public function refresh(string $feed): int
    {
        [$source, $prefix] = self::FEEDS[$feed];
        $response = Http::withoutRedirecting()->connectTimeout(6)->timeout(60)
            ->withOptions(['on_headers' => static function ($r) {
                if ((int) $r->getHeaderLine('Content-Length') > 12000000) {
                    throw new \RuntimeException('Feed too large');
                }
            }])->get($source)->throw();
        $body = $response->body();
        if (str_starts_with($body, "\x1f\x8b")) {
            $body = gzdecode($body, 16000000);
        }
        if (! $body || strlen($body) > 16000000 || ! str_contains($body, '</urlset>')) {
            return 0;
        }

        $root = 'https://'.parse_url($source, PHP_URL_HOST);
        preg_match_all('~<loc>\s*(https://[^<\s]{1,1024})\s*</loc>~i', $body, $links);
        $urls = [];
        foreach ($links[1] as $url) {
            if (! str_starts_with($url, $root.$prefix) || strpbrk($url, '?#') !== false
                || preg_match('~/(?:feedback|newsroom|legal|support|accessories|mobile-accessories|where-to-buy|review|techspec|compare)/~i', $url)) {
                continue;
            }
            $urls[$url] = true;
        }
        if ($urls) {
            Cache::put('listing:catalogue:'.$feed, array_keys($urls), now()->addDays(30));
        }

        return count($urls);
    }

    public function find(string $name): ?string
    {
        $model = $this->model($name);
        if (strlen($model) < 4) {
            return null;
        }
        $known = Cache::get('listing:verified:'.$model);
        if ($known) {
            return $known;
        }
        if (isset(self::ARCHIVE[$model])) {
            return self::ARCHIVE[$model];
        }

        $best = null;
        foreach (array_keys(self::FEEDS) as $feed) {
            foreach (Cache::get('listing:catalogue:'.$feed, []) as $url) {
                if (($best === null || strlen($url) < strlen($best))
                    && $this->matches($name, parse_url($url, PHP_URL_PATH))) {
                    $best = $url;
                }
            }
        }

        return $best;
    }

    public function reviews(string $name): array
    {
        return array_map(fn ($id) => 'https://www.youtube.com/watch?v='.$id, self::REVIEWS[$this->model($name)] ?? []);
    }

    public function archivedPhotos(string $name, string $source): array
    {
        // Public Dell gallery links from the original product page, for the discontinued R2 only.
        if ($this->model($name) !== 'alienwarem16r2' || $source !== self::ARCHIVE['alienwarem16r2']) {
            return [];
        }
        $base = 'https://i.dell.com/is/image/DellContent/content/dam/ss2/product-images/dell-client-products/notebooks/alienware-notebooks/alienware-m16-r2-intel/media-gallery/laptop-aw-m16r2-nt-bk-gallery-';

        return array_map(fn ($i) => $base.$i.'.psd?fmt=png-alpha&wid=900', [3, 4, 5, 2, 6, 7, 8]);
    }

    public function remember(string $name, string $source): void
    {
        // Never share signed links or query parameters between staff.
        if (strpbrk($source, '?#') === false) {
            Cache::put('listing:verified:'.$this->model($name), $source, now()->addDays(90));
        }
    }

    public function matches(string $name, string $title): bool
    {
        $model = $this->model($name);
        // Keep separators between adjacent numbers (Gen 7, 14-inch) distinct from "Gen 714".
        $title = preg_replace('/(?<=\d)[^a-z0-9]+(?=\d)/i', '/', $title);
        $joined = preg_replace('~[^a-z0-9/]~', '', strtolower($title));
        if ($model === 'xps139300' && str_contains($joined, 'xps9300')) {
            return true;
        }

        return strlen($model) >= 4 && preg_match('/'.preg_quote($model, '/').'(?!\d)/', $joined) === 1;
    }

    private function model(string $name): string
    {
        $name = preg_replace('/^(?:dell|lenovo|apple|samsung|asus)\s+/i', '', trim($name));

        return preg_replace('/[^a-z0-9]/', '', strtolower($name));
    }
}
