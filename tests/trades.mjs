import assert from 'node:assert/strict';
import {parseScreen} from '../public/trade-desk.js';
const input='Phone,TPS,CTPS\r\n"020 7946 0001",No,Yes\r\n02079460002,Yes,No\n';
assert.deepEqual(parseScreen(input,'tps,ctps'),[
 {phone:'02079460001',tps:false,ctps:true},{phone:'02079460002',tps:true,ctps:false}
]);
assert.deepEqual(parseScreen('2079460001;No;Yes','ctps,tps'),[{phone:'02079460001',tps:true,ctps:false}]);
assert.deepEqual(parseScreen('+442079460001\tNo\tNo','tps,ctps'),[{phone:'02079460001',tps:false,ctps:false}]);
for(const raw of ['',input+input,'02079460001,No,','02079460001,0,1','02079460001,No,Unknown','02079460001,No,No,No','Phone,CTPS,TPS\n02079460001,No,Yes','+33888999911,No,No']){
 assert.throws(()=>parseScreen(raw,'tps,ctps'));
}
console.log('Screening input and rejection tests passed');
