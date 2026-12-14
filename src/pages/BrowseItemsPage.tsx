import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Filter, PlusCircle, Search, XCircle } from 'lucide-react';
import { Post, PostType } from '../types/models';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { PostCard } from '../components/PostCard';

export function BrowseItemsPage({ type }: { type: PostType }) {
  const { config } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await portalService.listPosts({
          type,
          category,
          location,
          keyword,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          includeInactive: false,
        });
        if (active) setPosts(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load items.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [type, category, location, keyword, dateFrom, dateTo]);

  const clearFilters = () => {
    setKeyword('');
    setCategory('all');
    setLocation('all');
    setDateFrom('');
    setDateTo('');
  };

  const hasFilters =
    Boolean(keyword) || category !== 'all' || location !== 'all' || Boolean(dateFrom) || Boolean(dateTo);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {type === 'lost' ? 'Browse Lost Items' : 'Browse Found Items'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {type === 'lost'
              ? 'Open lost reports from MVGR students & staff. Spotted any of these? Open the post to message the owner.'
              : 'Items found on campus. Hidden verification details are protected. Press "This is mine" to claim yours.'}
          </p>
        </div>
        <Link
          to={type === 'lost' ? '/report/lost' : '/report/found'}
          className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-crimson-600 hover:bg-crimson-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm shrink-0"
        >
          <PlusCircle className="h-4 w-4" />
          {type === 'lost' ? 'Report Lost Item' : 'Report Found Item'}
        </Link>
      </div>

      {/* Filters Panel */}
      <section
        aria-label="Filter items"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 dark:text-white">
            <Filter className="h-4 w-4" /> Search &amp; Filters
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-600 hover:underline"
            >
              <XCircle className="h-3.5 w-3.5" /> Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <label htmlFor="search-kw" className="sr-only">
              Search keywords
            </label>
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              id="search-kw"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search title, brand, color, description..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="filter-cat" className="sr-only">
              Filter by category
            </label>
            <select
              id="filter-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            >
              <option value="all">All Categories</option>
              {config.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-loc" className="sr-only">
              Filter by location
            </label>
            <select
              id="filter-loc"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            >
              <option value="all">All Campus Locations</option>
              {config.locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs"
            />
            <input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs"
            />
          </div>
        </div>
      </section>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 p-6 text-center text-sm text-red-700">
          {error}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            No matching {type} items found
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Try clearing your filters or check back later. You can also submit a new report so we
            can match automatically.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-xl bg-navy-800 text-white px-4 py-2 text-sm font-semibold"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
