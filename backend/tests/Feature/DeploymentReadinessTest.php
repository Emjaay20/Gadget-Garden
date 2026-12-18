<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeploymentReadinessTest extends TestCase
{
    use RefreshDatabase;

    public function test_readiness_can_query_an_empty_catalogue_without_exposing_its_contents(): void
    {
        $this->get('/api/ready')->assertOk()->assertContent('OK');
    }
}
