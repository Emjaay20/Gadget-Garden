<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['slug', 'name', 'description', 'position', 'is_active'])]
class Category extends Model
{
    use HasFactory;

    // Public collections span historical and current inventory categories.
    // Keep their original IDs and staff reporting intact.
    public const GAMING = ['gaming', 'gaming-laptop', 'gaming-laptops'];

    public const LAPTOPS = ['laptops', 'laptop', 'business-laptop', 'business-laptops', 'workstation', 'workstations', ...self::GAMING];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    /** @param  Builder<Category>  $query */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    /** @param  Builder<Category>  $query */
    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('position')->orderBy('name');
    }
}
