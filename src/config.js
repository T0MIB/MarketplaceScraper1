import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 3000,
  brightDataApiKey: process.env.BRIGHTDATA_API_KEY || '',
  scrapeCron: process.env.SCRAPE_CRON || '0 */2 * * *',
  maxListings: Number(process.env.MAX_LISTINGS) || 20,
  minPriceEur: Number(process.env.MIN_PRICE_EUR) || 10000,
  datasetId: 'gd_lvt9iwuh6fbcwmx1a',
  brightDataUrl: 'https://api.brightdata.com/datasets/v3/scrape',
  searchUrls: [
    'https://www.facebook.com/marketplace/category/propertyforsale?exact=false&latitude=48.669&longitude=19.699&radius=250&minPrice=10000&sortBy=creation_time_descend',
    'https://www.facebook.com/marketplace/category/propertyrentals?exact=false&latitude=48.669&longitude=19.699&radius=250&minPrice=10000&sortBy=creation_time_descend',
  ],
};
