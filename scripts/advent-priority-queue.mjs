import {readFileSync,statSync} from 'node:fs';
import {priorityResearchQueue} from '../public/advent-priorities.js';
try{
 const [file,year='2027']=process.argv.slice(2);
 if(!file||statSync(file).size>500000)throw Error('Export fehlt oder ist zu groß');
 const exported=JSON.parse(readFileSync(file,'utf8'));
 const archive=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));
 console.log(JSON.stringify(priorityResearchQueue(exported,archive,Number(year)),null,2));
}catch(error){console.error('Prioritätsliste nicht verarbeitet: '+error.message);process.exitCode=1;}
