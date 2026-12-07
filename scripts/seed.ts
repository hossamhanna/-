import 'dotenv/config';
import {db,pool} from '../src/db';
import {categories,products,banners,settings} from '../src/db/schema';
import {seedCategories,seedProducts,seedBanners,seedSettings} from '../src/lib/catalog';
async function seed(){await db.transaction(async tx=>{await tx.insert(categories).values(seedCategories).onConflictDoNothing();await tx.insert(products).values(seedProducts).onConflictDoNothing();await tx.insert(banners).values(seedBanners).onConflictDoNothing();await tx.insert(settings).values({id:'store',value:seedSettings}).onConflictDoNothing()});console.log('تم تثبيت الكتالوج التجريبي.');}
seed().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>pool.end());
