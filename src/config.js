import './load-env.js';

function cleanEnv(value) {
  return String(value || '').trim().replace(/\\n$/g, '');
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  brightDataApiKey: cleanEnv(process.env.BRIGHTDATA_API_KEY),
  scrapeCron: process.env.SCRAPE_CRON || '0 */2 * * *',
  maxListings: Number(process.env.MAX_LISTINGS) || 20,
  maxMarketplaceListings: Number(process.env.MAX_MARKETPLACE_LISTINGS || process.env.MAX_LISTINGS) || 20,
  maxGroupPostsPerGroup: Number(process.env.MAX_GROUP_POSTS_PER_GROUP) || 5,
  maxStoredListings: Number(process.env.MAX_STORED_LISTINGS) || 100,
  minPriceEur: Number(process.env.MIN_PRICE_EUR) || 10000,
  supabaseUrl: cleanEnv(process.env.SUPABASE_URL),
  supabaseAnonKey: cleanEnv(process.env.SUPABASE_ANON_KEY),
  filesSupabaseUrl: cleanEnv(process.env.FILES_SUPABASE_URL),
  filesSupabaseAnonKey: cleanEnv(process.env.FILES_SUPABASE_ANON_KEY),
  geminiApiKey: cleanEnv(process.env.GEMINI_API_KEY),
  jwtSecret: cleanEnv(process.env.JWT_SECRET),
  backendApiUrl: cleanEnv(process.env.BACKEND_API_URL || process.env.VITE_API_URL),
  databaseUrl: cleanEnv(process.env.DATABASE_URL),
  gcpProjectId: cleanEnv(process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'nolabrex'),
  cloudSqlInstance: cleanEnv(
    process.env.CLOUD_SQL_INSTANCE || 'nolabrex:europe-west1:nolabrex-pg',
  ),
  datasetId: 'gd_lvt9iwuh6fbcwmx1a',
  groupsDatasetId: 'gd_lz11l67o2cb3r0lkj3',
  brightDataUrl: 'https://api.brightdata.com/datasets/v3/scrape',
  searchUrls: [
    'https://www.facebook.com/marketplace/category/propertyforsale?exact=false&latitude=48.669&longitude=19.699&radius=250&minPrice=10000&sortBy=creation_time_descend',
    'https://www.facebook.com/marketplace/category/propertyrentals?exact=false&latitude=48.669&longitude=19.699&radius=250&minPrice=10000&sortBy=creation_time_descend',
  ],
};
