<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Services\ManufacturerSearch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ListingAssistantTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/inventory/listing-preview';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config([
            'services.smartcrawl.url' => 'https://crawler.test',
            'services.smartcrawl.key' => 'crawler-key',
            'services.groq.key' => 'copy-key',
        ]);
    }

    public function test_preview_is_staff_only_and_rejects_unapproved_sources(): void
    {
        $input = ['name' => 'Alienware M16 R2', 'source' => 'https://dell.com.other.test/item'];
        $this->postJson(self::URL, $input)->assertUnauthorized();
        $this->actingAs($this->sales())->postJson(self::URL, $input)->assertForbidden();
        $this->forgetAuth();
        $this->actingAs($this->manager())->postJson(self::URL, $input)->assertUnprocessable();
        Http::assertNothingSent();
    }

    public function test_search_scrape_and_copy_are_suggestions_only(): void
    {
        $page = 'https://www.dell.com/en-us/shop/alienware-m16-laptop/spd/alienware-m16-r2-laptop';
        Http::fake([
            'crawler.test/v1/scrape' => Http::response(['jobId' => 'job-1']),
            'crawler.test/v1/jobs/job-1' => Http::sequence()->push(['status' => 'pending'])->push([
                'status' => 'completed', 'data' => [
                    'success' => true, 'metadata' => ['title' => 'Alienware m16 R2', 'finalUrl' => $page],
                    'links' => ['https://youtu.be/123456789ab'],
                    'html' => '<img src="/model.jpg"><img src="/logo.png"><img src="https://bad.test/photo.jpg"><img src="/model.jpg">'
                        .'<aside><img src="/other.jpg"></aside><img alt="Alienware M16 R1" src="/wrong.jpg">',
                ],
            ]),
            'api.groq.com/*' => Http::response(['choices' => [['message' => ['content' => json_encode([
                'short_description' => 'Alienware M16 R2', 'description' => '16GB RAM.', 'price' => 1,
            ])]]]]),
        ]);
        $this->actingAs($this->manager())->postJson(self::URL, [
            'name' => 'Alienware M16 R2', 'specs' => ['ram_gb' => '16'], 'raw' => 'private message',
        ])->assertOk()->assertJsonPath('data.source', $page)
            ->assertJsonPath('data.images', ['https://www.dell.com/model.jpg'])
            ->assertJsonPath('data.videos.2', 'https://www.youtube.com/watch?v=123456789ab')
            ->assertJsonPath('data.copy.description', '16GB RAM.')
            ->assertJsonMissingPath('data.copy.price')->assertJsonPath('data.warnings', []);
        Http::assertSent(fn ($r) => $r->url() === 'https://crawler.test/v1/scrape'
            && $r->hasHeader('Authorization', 'Bearer crawler-key') && $r['url'] === $page);
        Http::assertNotSent(fn ($r) => str_contains($r->body(), 'private message'));
        $this->assertDatabaseCount('products', 0);
    }

    public function test_lookup_degrades_without_credentials_or_when_crawler_fails(): void
    {
        config(['services.groq.key' => null]);
        Http::fake(['crawler.test/*' => Http::response([], 503)]);
        $this->actingAs($this->manager())->postJson(self::URL, [
            'name' => 'Alienware M16 R2', 'source' => 'https://www.dell.com/item',
        ])->assertOk()->assertJsonCount(2, 'data.warnings')->assertJsonPath('data.images', [])
            ->assertJsonPath('data.copy', null);
    }

    public function test_guest_source_lookup_skips_redirect_to_an_unapproved_site_and_unsafe_ai_text(): void
    {
        config(['services.smartcrawl.key' => null]);
        Http::fake([
            'crawler.test/v1/me' => Http::response(['guest' => ['allowed' => true]]),
            'crawler.test/v1/scrape' => Http::response(['jobId' => 'guest-1']),
            'crawler.test/v1/jobs/guest-1' => Http::response([
                'status' => 'completed', 'data' => [
                    'success' => true, 'metadata' => ['title' => 'Alienware M16 R2', 'finalUrl' => 'https://other.test/page'],
                    'html' => '<img src="https://www.dell.com/other.jpg">',
                ],
            ]),
            'api.groq.com/*' => Http::response(['choices' => [['message' => ['content' => json_encode([
                'short_description' => 'Summary', 'description' => '<script>unsafe</script>',
            ])]]]]),
        ]);
        $this->actingAs($this->manager())->postJson(self::URL, [
            'name' => 'Alienware M16 R2', 'source' => 'https://www.dell.com/item',
        ])->assertOk()->assertJsonCount(2, 'data.warnings')->assertJsonPath('data.images', [])
            ->assertJsonPath('data.source', null)->assertJsonPath('data.copy', null);
        Http::assertSentCount(4);
    }

    public function test_index_uses_only_approved_product_paths_and_keeps_last_successful_refresh(): void
    {
        $url = 'https://www.lenovo.com/us/en/p/laptops/lenovo-thinkpad-t14-gen-7-14-inch-amd/123';
        $xml = '<urlset><url><loc>'.$url.'</loc></url><url><loc>https://www.lenovo.com.other.test/us/en/p/test</loc></url>'
            .'<url><loc>https://www.lenovo.com/us/en/support/item</loc></url></urlset>';
        Http::fake(['www.lenovo.com/*' => Http::sequence()->push(gzencode($xml))->push('incomplete')]);
        $search = app(ManufacturerSearch::class);
        $this->assertSame(1, $search->refresh('lenovo'));
        $this->assertSame(0, $search->refresh('lenovo'));
        $this->assertSame($url, $search->find('Lenovo ThinkPad T14 Gen 7'));
        $this->assertNull($search->find('ThinkPad T14 Gen 8'));
        $this->assertFalse($search->matches('Alienware M16 R2', 'Alienware M16 R20'));
        Http::assertSentCount(2);
    }

    public function test_verified_source_can_be_reused_without_an_external_search(): void
    {
        $page = 'https://www.hp.com/product/elitebook';
        Http::fake([
            'crawler.test/v1/scrape' => Http::response(['jobId' => 'hp']),
            'crawler.test/v1/jobs/hp' => Http::response([
                'status' => 'completed', 'data' => [
                    'success' => true, 'metadata' => ['title' => 'HP EliteBook 840 G9', 'finalUrl' => $page],
                    'html' => '<img src="/laptop.jpg">',
                ],
            ]),
        ]);
        config(['services.groq.key' => null]);
        $this->actingAs($this->manager())->postJson(self::URL, [
            'name' => 'HP EliteBook 840 G9', 'source' => $page,
        ])->assertOk()->assertJsonPath('data.images.0', 'https://www.hp.com/laptop.jpg');
        $this->assertSame($page, app(ManufacturerSearch::class)->find('HP Elitebook 840 G9'));
        $this->postJson(self::URL, ['name' => 'HP Elitebook 840 G9'])
            ->assertOk()->assertJsonPath('data.images.0', 'https://www.hp.com/laptop.jpg');
        Http::assertSentCount(2);
    }

    public function test_blocked_page_uses_only_model_specific_archive_and_keeps_manual_review(): void
    {
        config(['services.groq.key' => null]);
        Http::fake([
            'crawler.test/v1/scrape' => Http::response(['jobId' => 'blocked']),
            'crawler.test/v1/jobs/blocked' => Http::response(['status' => 'failed', 'errorCode' => 'anti_bot_detected']),
        ]);
        $this->actingAs($this->manager())->postJson(self::URL, ['name' => 'Alienware M16 R2'])
            ->assertOk()->assertJsonCount(7, 'data.images')->assertJsonCount(2, 'data.videos')
            ->assertJsonCount(3, 'data.warnings');
        $this->postJson(self::URL, ['name' => 'Alienware M16 R1'])
            ->assertOk()->assertJsonPath('data.images', [])->assertJsonPath('data.videos', []);
        Http::assertSentCount(2);
    }

    public function test_reviewed_fields_survive_creation_and_the_device_is_buyable(): void
    {
        $payload = [
            'name' => 'ALIENWARE M16 R2', 'brand' => 'Alienware', 'kind' => 'unit',
            'category_id' => Category::factory()->create()->id, 'ram_gb' => 16, 'storage_gb' => 1024,
            'processor' => 'Intel Ultra 7 155H', 'graphics' => 'NVIDIA GeForce RTX 4070 · 8GB',
            'storage_type' => 'SSD', 'resolution' => 'QHD+ 240Hz IPS', 'screen_size' => '16 in',
            'first_unit' => ['price' => 2400000, 'condition' => 'open_box', 'sku' => 'GG-M16-001'],
            'images' => ['https://www.dell.com/'.str_repeat('a', 260).'.jpg'],
        ];
        $this->actingAs($this->manager())->postJson('/api/inventory', $payload)
            ->assertCreated()->assertJsonPath('data.ram_gb', 16)->assertJsonPath('data.from_price', 2400000)
            ->assertJsonPath('data.images.0.type', 'official_stock');
        $product = Product::sole();
        $unit = $product->units()->sole();
        $this->assertSame('acquired', $unit->events()->sole()->event);
        $this->getJson('/api/shop/products/'.$product->slug)->assertOk()
            ->assertJsonPath('data.units.0.condition', 'open_box')
            ->assertJsonPath('data.units.0.specs.storage_gb', 1024)
            ->assertJsonPath('data.units.0.specs.gpu', $payload['graphics']);
        $this->postJson('/api/inventory', $payload)->assertUnprocessable();
        $this->assertDatabaseCount('products', 1);
    }
}
