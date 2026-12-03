import {test} from "node:test";
import assert from "node:assert/strict";
import {loadLiveAcademics} from "../lib/academics/live-academics.ts";
const teacher={role:"teacher",aal:"aal1",schoolId:"school1",staffId:"teacher1",fullName:"Teacher One",title:"Teacher"};
const sample={
  academic_years:[{id:"year1",school_id:"school1",name:"2026–27",is_current:true,start_date:"2026-06-01",end_date:"2027-05-31"}],
  classes:[{id:"class1",school_id:"school1",academic_year_id:"year1",grade_code:"4A",name:"Class 4A",subject_focus:"Maths"},{id:"class2",school_id:"school1",academic_year_id:"year1",grade_code:"3A",name:"Class 3A",subject_focus:"English"},{id:"foreign",school_id:"school2",academic_year_id:"year1",grade_code:"4A",name:"Foreign class",subject_focus:""}],
  teacher_class_assignments:[{id:"a1",school_id:"school1",academic_year_id:"year1",class_id:"class1",staff_id:"teacher1",is_primary:true},{id:"a2",school_id:"school1",academic_year_id:"year1",class_id:"class2",staff_id:"teacher2",is_primary:true}],
  student_enrollments:[{id:"e1",school_id:"school1",academic_year_id:"year1",class_id:"class1",student_id:"p1",roll_number:"1",status:"active",enrolled_at:"2026-01-01",ended_at:null},{id:"e2",school_id:"school1",academic_year_id:"year1",class_id:"class2",student_id:"p2",roll_number:"1",status:"active",enrolled_at:"2026-01-01",ended_at:null}],
  students:[{id:"p1",school_id:"school1",full_name:"Pupil One",admission_code:"P1",status:"active"},{id:"p2",school_id:"school1",full_name:"Pupil Two",admission_code:"P2",status:"active"}],
  school_staff:[{id:"teacher1",school_id:"school1",full_name:"Teacher One",staff_role:"teacher",title:"Teacher",is_active:true},{id:"teacher2",school_id:"school1",full_name:"Teacher Two",staff_role:"teacher",title:"Teacher",is_active:true}]
};
function client(tables=sample,fail){
  const reads=[];
  return {reads,from(name){
    reads.push(name);let rows=[...(tables[name]??[])];let selection=[];
    const result=()=>({data:rows.map(row=>Object.fromEntries(selection.map(k=>[k,row[k]]))),error:name===fail?{message:"database failure"}:null});
    const chain={select(fields){selection=fields.split(",");return chain},eq(k,v){rows=rows.filter(r=>r[k]===v);return chain},lte(k,v){rows=rows.filter(r=>r[k]<=v);return chain},or(){return chain},in(k,v){rows=rows.filter(r=>v.includes(r[k]));return chain},order(){return chain},range(start,end){rows=rows.slice(start,end+1);return chain},maybeSingle:async()=>{const r=result();return {...r,data:r.data[0]??null}},then(resolve){return Promise.resolve(result()).then(resolve)}};
    return chain;
  }};
}
test("teacher sees only assigned current school class and roster",async()=>{
  const db=client();const r=await loadLiveAcademics(teacher,db);
  assert.equal(r.status,"ready");assert.deepEqual(r.data.classes.map(row=>row.id),["class1"]);
  assert.deepEqual(r.data.classes[0].pupils.map(row=>row.id),["p1"]);
  assert(!db.reads.includes("school_staff"));
});
test("admin AAL2 receives own school's current classes and staff",async()=>{
  const db=client();const r=await loadLiveAcademics({...teacher,role:"school_admin",aal:"aal2"},db);
  assert.equal(r.status,"ready");assert.equal(r.data.classes.length,2);assert.equal(r.data.staff.length,2);
});
test("admin AAL1 blocked before data reads",async()=>{
  const db=client();assert.deepEqual(await loadLiveAcademics({...teacher,role:"school_admin"},db),{status:"unavailable"});assert.equal(db.reads.length,0);
});
test("a database failure never presents fictional or partial records",async()=>{
  assert.deepEqual(await loadLiveAcademics(teacher,client(sample,"students")),{status:"unavailable"});
});
test("no current year gives an honest empty state",async()=>{
  const db=client({...sample,academic_years:[]});const r=await loadLiveAcademics(teacher,db);
  assert.equal(r.status,"ready");assert.equal(r.data.year,null);assert.equal(r.data.classes.length,0);
});
