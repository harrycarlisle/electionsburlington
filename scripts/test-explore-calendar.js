import assert from 'node:assert/strict';
import {
  dateKey, dateRange, weekendDays, available, inRange,
  selectEvents, checkedOn, detailLink, requiresCheck
} from '../lib/explore-calendar.js';

const now = Date.parse('2026-12-28T01:00:00Z');
const sunday = dateKey(now);
assert.equal(sunday,'2026-12-27');
assert.deepEqual(weekendDays(sunday),[sunday]);
assert.deepEqual(weekendDays('2026-12-28'),['2027-01-01','2027-01-02','2027-01-03']);
assert.deepEqual(dateRange('tomorrow',sunday),['2026-12-28','2026-12-28']);
assert.deepEqual(dateRange('next-7',sunday),[sunday,'2027-01-02']);
assert.deepEqual(dateRange('next-30',sunday),[sunday,'2027-01-25']);
assert.deepEqual(dateRange('weekend','2026-12-26'),['2026-12-26',sunday]);
assert.equal(dateKey('2027-03-14T04:59:59Z'),'2027-03-13');
assert.equal(dateKey('2027-03-15T04:00:00Z'),'2027-03-15');
assert.equal(dateKey('2027-11-08T04:59:59Z'),'2027-11-07');

const row = {
  id:'night', title:'À la carte', category:'Music', venue:'Test stage',
  location:'Burlington', dateLabel:'Sun, Dec 27', verifiedAt:sunday,
  source:'https://example.org/event', start:'2026-12-27T20:00:00-05:00',
  end:'2026-12-28T00:00:00-05:00', isFree:true
};
assert.equal(available(row,now),true);
assert.equal(available(row,Date.parse(row.end)),false);
assert.equal(inRange(row,dateRange('today',sunday)),true);
assert.equal(inRange(row,dateRange('tomorrow',sunday)),false);
assert.equal(inRange({...row,end:'2026-12-28T00:00:01-05:00'},dateRange('tomorrow',sunday)),true);
assert.equal(available({...row,status:'cancelled'},now),false);
assert.equal(available({...row,source:null},now),false);
assert.equal(available({...row,end:row.start},now),false);
assert.equal(available({...row,status:'check-needed'},now),true);
assert.equal(requiresCheck({...row,status:'check-needed'},now),true);
assert.equal(requiresCheck(row,now),false);
assert.match(checkedOn(row),/27, 2026/);
assert.equal(detailLink({...row,url:'/events/walk/'}),'/events/walk/');
assert.equal(detailLink({...row,url:'//other-host.com'}),'');
const choices = [row, row, {...row,id:'paid',category:'Art',familyFriendly:true,isFree:false}];
assert.equal(selectEvents(choices,{},now).length,2);
assert.deepEqual(selectEvents(choices,{query:'a la stage',category:'Music',free:true},now),[row]);
assert.equal(selectEvents(choices,{family:true,free:true},now).length,0);
assert.equal(selectEvents(choices,{family:true},now)[0].id,'paid');
console.log('PASS Toronto calendar boundaries, DST, expiry, search, filters, source checks');
