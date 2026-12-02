import { writeFileSync } from 'fs';
import { toCsv } from '../src/lib/parse';
import { SAMPLE_PLAN, generateSampleSpend } from '../src/lib/sample';
writeFileSync('public/sample/media-plan.csv', toCsv(SAMPLE_PLAN));
writeFileSync('public/sample/spend-export.csv', toCsv(generateSampleSpend()));
console.log('wrote sample CSVs');
