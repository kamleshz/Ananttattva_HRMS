import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { authenticate, authorize } from '../middleware/auth.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { HttpError } from '../utils/httpError.js'
import { User } from '../models/User.js'
import { Employee } from '../models/Employee.js'
import { OrganizationProfile } from '../models/Organization.js'
import { Candidate, CandidateActivity, CandidateCommunication, CandidateDocument, CandidateRejection, Interview, InterviewFeedback, JobOpening, Notification, OfferApproval, OfferLetter, OfferTemplate, RecruitmentSetting, ScreeningChecklist } from '../models/Recruitment.js'
import { candidateStages, createPublicOfferToken, generateOfferPdf, notifyRoles, recordActivity, validateCandidateTransition } from '../services/recruitmentService.js'
import { sendGraphEmail } from '../services/mailService.js'
import { env } from '../config/env.js'

const router = Router()
const hrRoles = ['super_admin','admin','hr_admin','hr_admin_manager']
const upload = multer({ storage:multer.memoryStorage(), limits:{fileSize:5*1024*1024}, fileFilter:(_req,file,cb) => cb(null,['application/pdf','image/jpeg','image/png','image/webp'].includes(file.mimetype)) })
const optionalString = z.string().optional().or(z.literal(''))
const optionalNumber = z.coerce.number().nonnegative().optional()
const optionalJobOpeningId = z.union([
  z.string().regex(/^[0-9a-fA-F]{24}$/),
  z.string().length(0).transform(() => undefined),
  z.null().transform(() => undefined),
  z.undefined(),
]).optional();

const candidateInput = z.object({
  firstName:z.string().min(1), middleName:optionalString, lastName:z.string().min(1), photo:optionalString, email:z.email(), mobile:z.string().min(7), alternateMobile:optionalString,
  dateOfBirth:z.coerce.date().optional(), gender:optionalString, currentCity:optionalString, address:optionalString, preferredLocation:optionalString, pan:optionalString,
  position:z.string().min(1), department:optionalString, designation:optionalString, employmentType:z.enum(['Permanent','Probation','Contract','Internship','Consultant']).optional(), workLocation:optionalString,
  jobOpening: optionalJobOpeningId, jobOpeningId: optionalJobOpeningId,
  hiringManager:z.string().optional(), recruiter:z.string().optional(), source:optionalString, expectedJoiningDate:z.coerce.date().optional(), totalExperience:optionalNumber, relevantExperience:optionalNumber,
  currentCompany:optionalString, currentDesignation:optionalString, currentCTC:optionalNumber, expectedCTC:optionalNumber, noticePeriod:optionalString, lastWorkingDate:z.coerce.date().optional(), negotiableNoticePeriod:z.boolean().optional(),
  skills:z.array(z.string()).optional(), qualification:optionalString, employmentStatus:z.enum(['Employed','Serving Notice Period','Unemployed','Fresher']).optional(), notes:optionalString, duplicateOverride:z.boolean().optional(),
})

router.use(authenticate)

router.get('/dashboard', authorize(...hrRoles), asyncHandler(async (_req,res) => {
  const [stageCounts, interviewCounts, offerCounts, recentCandidates, interviews] = await Promise.all([
    Candidate.aggregate([{ $group:{ _id:'$currentStage', count:{ $sum:1 } } }], { allowDiskUse: true }), Interview.aggregate([{ $group:{ _id:'$status', count:{ $sum:1 } } }], { allowDiskUse: true }),
    OfferLetter.aggregate([{ $group:{ _id:'$status', count:{ $sum:1 } } }], { allowDiskUse: true }), Candidate.find().allowDiskUse(true).sort({updatedAt:-1}).limit(8),
    Interview.find({ date:{ $gte:new Date(new Date().setHours(0,0,0,0)) } }).populate('candidate','firstName lastName position').populate('interviewers','firstName lastName').allowDiskUse(true).sort({date:1}).limit(8),
  ])
  res.json({success:true,data:{stageCounts:Object.fromEntries(stageCounts.map(x=>[x._id,x.count])),interviewCounts:Object.fromEntries(interviewCounts.map(x=>[x._id,x.count])),offerCounts:Object.fromEntries(offerCounts.map(x=>[x._id,x.count])),recentCandidates,interviews,stages:candidateStages}})
}))

router.get('/candidates', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const filter={}
  if(req.query.search) filter.$text={$search:req.query.search}
  for(const field of ['department','source','currentStage','status','position']) if(req.query[field]) filter[field]=req.query[field]
  const jobOpeningRaw = req.query.jobOpeningId || req.query.jobOpening;
  if (jobOpeningRaw) {
    const JOID_RE = /^[0-9a-fA-F]{24}$/;
    if (JOID_RE.test(String(jobOpeningRaw).trim())) filter.jobOpening = jobOpeningRaw;
  }
  const items=await Candidate.find(filter).allowDiskUse(true).populate('recruiter hiringManager','firstName lastName').populate('jobOpening','title department employmentType status position location openings minExperience maxExperience').sort({updatedAt:-1}).limit(200)
  res.json({success:true,data:items})
}))
router.post('/candidates', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const input=candidateInput.parse(req.body)
  const duplicate=await Candidate.findOne({$or:[{email:input.email.toLowerCase()},{mobile:input.mobile},...(input.pan?[{pan:input.pan.toUpperCase()}]:[])]})
  if(duplicate&&!input.duplicateOverride) throw new HttpError(409,'A candidate with the same email, mobile number or PAN already exists.',{existingCandidateId:duplicate.id})
  if(duplicate&&!['super_admin','admin'].includes(req.user.role)) throw new HttpError(403,'Only Admin or Super Admin can continue with a possible duplicate candidate')
  const jobOpeningRef = input.jobOpening || input.jobOpeningId || null;
  const candidate=await Candidate.create({...input,jobOpening:jobOpeningRef,candidateCode:`CAND-${Date.now().toString().slice(-6)}`,createdBy:req.user._id,updatedBy:req.user._id})
  if (jobOpeningRef) {
    try { await JobOpening.updateOne({ _id: jobOpeningRef }, { $set: { updatedAt: new Date() } }).exec(); } catch (_) {}
  }
  await recordActivity(req,{action:'Candidate Created',candidate:candidate._id,message:`Candidate created by ${req.user.firstName} ${req.user.lastName}${jobOpeningRef ? ' for selected job opening' : ''}`})
  res.status(201).json({success:true,data:candidate})
}))
router.get('/candidates/:id', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const candidate=await Candidate.findById(req.params.id).populate('recruiter hiringManager','firstName lastName email').populate('jobOpening','title department employmentType position status location openings minExperience maxExperience')
  if(!candidate) throw new HttpError(404,'Candidate not found')
  const [interviews,feedback,documents,offers,activity]=await Promise.all([Interview.find({candidate:candidate._id}).populate('interviewers','firstName lastName email').sort({date:-1}),InterviewFeedback.find({candidate:candidate._id}).populate('interviewer','firstName lastName'),CandidateDocument.find({candidate:candidate._id}),OfferLetter.find({candidate:candidate._id}).select('-compensation').sort({version:-1}),CandidateActivity.find({candidate:candidate._id}).populate('performedBy','firstName lastName').sort({createdAt:-1})])
  res.json({success:true,data:{candidate,interviews,feedback,documents,offers,activity}})
}))
router.put('/candidates/:id', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const schema = candidateInput.partial();
  const input=schema.parse(req.body); const candidate=await Candidate.findById(req.params.id)
  if(!candidate) throw new HttpError(404,'Candidate not found')
  const email = input.email ? String(input.email).toLowerCase() : null;
  const mobile = input.mobile ? String(input.mobile).trim() : null;
  const pan = input.pan ? String(input.pan).toUpperCase().trim() : null;
  if (email || mobile || pan) {
    const dupQ = { $and: [{ _id: { $ne: candidate._id } }], $or: [] };
    if (email) dupQ.$or.push({ email });
    if (mobile) dupQ.$or.push({ mobile });
    if (pan) dupQ.$or.push({ pan });
    if (dupQ.$or.length) {
      const duplicate = await Candidate.findOne(dupQ);
      if (duplicate) {
        if (!input.duplicateOverride) throw new HttpError(409, 'Another candidate with the same email, mobile number or PAN already exists.', { existingCandidateId: duplicate.id });
        if (!['super_admin','admin'].includes(req.user.role)) throw new HttpError(403, 'Only Admin or Super Admin can save changes when a duplicate candidate exists.');
      }
    }
  }
  if (input.jobOpening || input.jobOpeningId) candidate.jobOpening = input.jobOpening || input.jobOpeningId || candidate.jobOpening;
  const oldValues=candidate.toObject(); Object.assign(candidate,input,{updatedBy:req.user._id}); await candidate.save()
  await recordActivity(req,{action:'Candidate Updated',candidate:candidate._id,oldValues,newValues:candidate.toObject(),message:'Candidate details updated'})
  res.json({success:true,data:candidate})
}))
router.patch('/candidates/:id/status', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const input=z.object({stage:z.string(),screeningScore:z.coerce.number().optional(),screeningChecklist:z.record(z.string(),z.string()).optional(),screeningHrNote:optionalString}).parse(req.body)
  const {stage}=input, candidate=await Candidate.findById(req.params.id)
  if(!candidate) throw new HttpError(404,'Candidate not found')
  if(['Selected','Offer Draft','Pending Super Admin Approval','Approved','Offer Sent','Offer Viewed','Offer Accepted','Onboarding Pending','Joined'].includes(stage)) throw new HttpError(403,'Use the secured workflow action for this stage')
  validateCandidateTransition(candidate.currentStage,stage,req.user.role); const old=candidate.currentStage
  if(input.screeningScore!=null||input.screeningChecklist||input.screeningHrNote!=null){
    candidate.screening={ score:input.screeningScore??candidate.screening?.score, checklist:input.screeningChecklist??candidate.screening?.checklist, hrNote:input.screeningHrNote??candidate.screening?.hrNote, submittedBy:req.user._id, submittedAt:new Date() }
  }
  candidate.currentStage=stage; candidate.updatedBy=req.user._id; await candidate.save()
  // HR screening hands the candidate to the HR Admin Manager: notify them so the
  // shortlisted candidate gets reviewed. The manager's own decisions do not re-notify.
  if(stage==='Shortlisted'&&old!=='Shortlisted'&&req.user.$locals?.isHrAdminManager!==true){
    await notifyRoles(User,['hr_admin_manager'],{type:'Candidate shortlisted',title:'Shortlist review required',message:`${candidate.firstName} ${candidate.lastName} · ${candidate.position} is ready for your review`,candidate:candidate._id})
  }
  await recordActivity(req,{action:'Candidate Stage Changed',candidate:candidate._id,oldValues:{stage:old},newValues:{stage},message:`Moved from ${old} to ${stage}`})
  res.json({success:true,data:candidate})
}))
router.post('/candidates/:id/hr-review', asyncHandler(async (req,res) => {
  const isManager=req.user.$locals?.isHrAdminManager===true||['super_admin','admin'].includes(req.user.role)
  if(!isManager) throw new HttpError(403,'Only the HR Admin Manager can review shortlisted candidates')
  const input=z.object({decision:z.enum(['Hold','Shortlist','Shortlist for Interview','Reject']),note:optionalString}).parse(req.body)
  const candidate=await Candidate.findById(req.params.id)
  if(!candidate) throw new HttpError(404,'Candidate not found')
  if(candidate.currentStage!=='Shortlisted') throw new HttpError(409,'Shortlist review is only available while the candidate is Shortlisted')
  candidate.hrManagerReview={ decision:input.decision, note:input.note, reviewedBy:req.user._id, reviewedAt:new Date() }
  if(input.decision==='Hold') candidate.currentStage='Position On Hold'
  else if(input.decision==='Reject'){
    candidate.currentStage='Rejected'; candidate.status='Rejected'
    candidate.rejection={ reason:'Other', noteText:input.note||'Rejected at HR Admin Manager shortlist review', rejectedBy:req.user._id, rejectedAt:new Date() }
    await CandidateRejection.create({ candidate:candidate._id, fromStage:'Shortlisted', toStage:'Rejected', reason:'Other', noteText:input.note||'Rejected at HR Admin Manager shortlist review', rejectedBy:req.user._id })
  }
  // 'Shortlist' confirms the candidate; 'Shortlist for Interview' keeps them Shortlisted and unlocks scheduling.
  candidate.updatedBy=req.user._id; await candidate.save()
  await recordActivity(req,{action:'HR Manager Review',candidate:candidate._id,newValues:{decision:input.decision},message:`HR Admin Manager decision: ${input.decision}`})
  res.json({success:true,data:candidate})
}))
router.post('/candidates/:id/transition', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const input=z.object({toStage:z.string().min(1),notes:optionalString,rejection:z.object({reason:z.enum(['Experience mismatch','Skill mismatch','CTC expectations too high','Notice period too long','Location mismatch','Failed interview rounds','Academic backlog / marks','Document verification failed','Candidate declined offer','Candidate no-show','Duplicate profile','Other']),noteText:optionalString}).optional()}).parse(req.body)
  const candidate=await Candidate.findById(req.params.id)
  if(!candidate) throw new HttpError(404,'Candidate not found')
  const fromStage=candidate.currentStage
  validateCandidateTransition(fromStage,input.toStage,req.user.role)
  candidate.currentStage=input.toStage
  candidate.updatedBy=req.user._id
  if(input.toStage==='Rejected'||input.rejection){
    candidate.status='Rejected'
    candidate.rejection={reason:input.rejection?.reason,rejectedBy:req.user._id,rejectedAt:new Date(),noteText:input.rejection?.noteText}
    await CandidateRejection.create({candidate:candidate._id,fromStage,toStage:input.toStage,reason:input.rejection?.reason||'Other',noteText:input.rejection?.noteText||input.notes,rejectedBy:req.user._id})
  }
  await candidate.save()
  await recordActivity(req,{action:'Candidate Stage Transition',candidate:candidate._id,oldValues:{stage:fromStage},newValues:{stage:input.toStage,notes:input.notes},message:`Transitioned from ${fromStage} to ${input.toStage}${input.notes?`: ${input.notes}`:''}`})
  res.json({success:true,data:candidate})
}))
router.post('/candidates/:id/screening-checklist', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const defaultWeights={resume_valid:10,contactable:10,min_exp_meet:15,notice_ok:15,current_ctc_band:15,expected_ctc_acceptable:10,location_match:10,mandatory_skills_60pct:20,red_flags_clear:0}
  const validCheckIds=Object.keys(defaultWeights)
  const itemSchema=z.object({checkId:z.enum(validCheckIds),weight:z.number().nonnegative().optional(),status:z.enum(['Pass','Fail','N/A']),hrNote:optionalString,autoFilled:z.boolean().optional()})
  const input=z.object({items:z.array(itemSchema).min(1)}).parse(req.body)
  const candidate=await Candidate.findById(req.params.id)
  if(!candidate) throw new HttpError(404,'Candidate not found')
  const items=input.items.map(it=>({...it,weight:it.weight!=null?it.weight:defaultWeights[it.checkId]}))
  let totalWeight=0, earnedWeight=0
  for(const it of items){
    if(it.status!=='N/A'){ totalWeight+=it.weight; if(it.status==='Pass') earnedWeight+=it.weight }
  }
  const overallScore=totalWeight>0?Math.round((earnedWeight/totalWeight)*100):0
  let suggestedNextAction='Hold'
  if(overallScore>=80) suggestedNextAction='Shortlist'
  else if(overallScore<50) suggestedNextAction='Reject'
  const checklist=await ScreeningChecklist.findOneAndUpdate({candidate:candidate._id},{candidate:candidate._id,items,overallScore,completedAt:new Date(),completedBy:req.user._id,suggestedNextAction},{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true})
  if(candidate.currentStage==='New Candidate'||candidate.currentStage==='Screening'){ candidate.currentStage=suggestedNextAction==='Reject'?'Rejected':suggestedNextAction==='Shortlist'?'Shortlisted':'Screening'; candidate.updatedBy=req.user._id; await candidate.save() }
  if(suggestedNextAction==='Reject'){ await CandidateRejection.create({candidate:candidate._id,fromStage:candidate.currentStage,toStage:'Rejected',reason:'Other',noteText:'Auto-rejected by screening checklist score',rejectedBy:req.user._id}) }
  await recordActivity(req,{action:'Screening Checklist Completed',candidate:candidate._id,message:`Screening score: ${overallScore}/100, suggested action: ${suggestedNextAction}`})
  res.json({success:true,data:{score:overallScore,action:suggestedNextAction,checklist}})
}))
router.post('/candidates/:id/documents', authorize(...hrRoles), upload.single('file'), asyncHandler(async (req,res) => {
  if(!req.file) throw new HttpError(422,'A PDF or image document is required')
  const candidate=await Candidate.findById(req.params.id); if(!candidate) throw new HttpError(404,'Candidate not found')
  const document=await CandidateDocument.create({candidate:candidate._id,documentType:req.body.documentType||'Other Supporting Document',fileName:req.file.originalname,mimeType:req.file.mimetype,size:req.file.size,storageKey:`candidate/${candidate.id}/${Date.now()}`,fileData:req.file.buffer,uploadedBy:req.user._id})
  await recordActivity(req,{action:'Candidate Document Uploaded',candidate:candidate._id,message:`${document.documentType} uploaded`}); res.status(201).json({success:true,data:document})
}))
router.get('/documents/:id/download', authorize(...hrRoles), asyncHandler(async (req,res) => { const document=await CandidateDocument.findById(req.params.id).select('+fileData'); if(!document) throw new HttpError(404,'Document not found'); res.set({'Content-Type':document.mimeType,'Content-Disposition':`attachment; filename="${document.fileName.replace(/"/g,'')}"`,'Cache-Control':'private, no-store'}).send(document.fileData) }))

router.get('/interviews', asyncHandler(async (req,res) => {
  const filter={}; if(req.user.role==='manager') filter.interviewers=req.user._id; else if(!hrRoles.includes(req.user.role)) throw new HttpError(403,'You do not have permission for recruitment interviews')
  if(req.query.status) filter.status=req.query.status
  const items=await Interview.find(filter).allowDiskUse(true).populate('candidate','candidateCode firstName lastName position department currentStage').populate('interviewers','firstName lastName email').sort({date:1})
  res.json({success:true,data:items})
}))
router.get('/interviews/:id', asyncHandler(async (req,res) => { const interview=await Interview.findById(req.params.id).populate('candidate').populate('interviewers','firstName lastName email'); if(!interview) throw new HttpError(404,'Interview not found'); if(req.user.role==='manager'&&!interview.interviewers.some(x=>x.id===req.user.id)) throw new HttpError(403,'This interview is not assigned to you'); res.json({success:true,data:interview}) }))
router.post('/interviews', authorize(...hrRoles), asyncHandler(async (req,res) => {
  const input=z.object({candidate:z.string(),round:z.string(),interviewType:z.string(),date:z.coerce.date(),startTime:z.string(),endTime:z.string(),interviewers:z.array(z.string()).min(1),meetingMode:z.string(),meetingLink:optionalString,location:optionalString,instructions:optionalString,internalNotes:optionalString}).parse(req.body)
  const candidate=await Candidate.findById(input.candidate); if(!candidate) throw new HttpError(404,'Candidate not found')
  const conflict=await Interview.findOne({interviewers:{$in:input.interviewers},date:input.date,startTime:{$lt:input.endTime},endTime:{$gt:input.startTime},status:{$in:['Scheduled','Rescheduled']}}); if(conflict) throw new HttpError(409,'One or more interviewers are unavailable at this time')
  const interview=await Interview.create({...input,scheduledBy:req.user._id}); if(['New Candidate','Screening','Shortlisted'].includes(candidate.currentStage)) candidate.currentStage='Interview Scheduled'; await candidate.save()
  await recordActivity(req,{action:'Interview Scheduled',candidate:candidate._id,message:`${input.round} scheduled`})
  await Notification.insertMany(input.interviewers.map(recipient=>({recipient,type:'Interview assigned',title:'New interview assigned',message:`${candidate.firstName} ${candidate.lastName} · ${input.round}`,candidate:candidate._id})))
  res.status(201).json({success:true,data:interview})
}))
router.put('/interviews/:id', authorize(...hrRoles), asyncHandler(async (req,res) => { const interview=await Interview.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true}); if(!interview) throw new HttpError(404,'Interview not found'); await recordActivity(req,{action:'Interview Rescheduled',candidate:interview.candidate,message:'Interview details updated'}); res.json({success:true,data:interview}) }))
router.patch('/interviews/:id/status', authorize(...hrRoles), asyncHandler(async (req,res) => { const {status}=z.object({status:z.enum(['Scheduled','Completed','Cancelled','Rescheduled','No Show'])}).parse(req.body), interview=await Interview.findById(req.params.id); if(!interview) throw new HttpError(404,'Interview not found'); interview.status=status; await interview.save(); if(status==='Completed'){const pending=interview.interviewers.map(recipient=>({recipient,type:'Interview feedback pending',title:'Feedback required',message:`Submit feedback for ${interview.round}`,candidate:interview.candidate})); if(pending.length) await Notification.insertMany(pending);const remaining=await Interview.countDocuments({candidate:interview.candidate,status:{$nin:['Completed','Cancelled']}});if(!remaining)await Candidate.findByIdAndUpdate(interview.candidate,{currentStage:'Interview Completed'})} res.json({success:true,data:interview}) }))
router.post('/interviews/:id/feedback', asyncHandler(async (req,res) => {
  const interview=await Interview.findById(req.params.id); if(!interview) throw new HttpError(404,'Interview not found')
  if(!interview.interviewers.some(id=>id.toString()===req.user.id)) throw new HttpError(403,'Only assigned interviewers can submit feedback')
  if(interview.status!=='Completed') throw new HttpError(409,'Feedback can be submitted after interview completion')
  const input=z.object({technicalSkills:z.number().min(1).max(5),communication:z.number().min(1).max(5),problemSolving:z.number().min(1).max(5),roleKnowledge:z.number().min(1).max(5),cultureFit:z.number().min(1).max(5),experienceRelevance:z.number().min(1).max(5),strengths:optionalString,concerns:optionalString,detailedFeedback:z.string().min(3),recommendation:z.enum(['Strong Hire','Hire','Hold','Reject','Strong Reject'])}).parse(req.body)
  const feedback=await InterviewFeedback.create({...input,interview:interview._id,candidate:interview.candidate,interviewer:req.user._id}); interview.feedbackSubmitted=true; await interview.save(); await recordActivity(req,{action:'Feedback Submitted',candidate:interview.candidate,message:`Feedback submitted by ${req.user.firstName} ${req.user.lastName}`}); res.status(201).json({success:true,data:feedback})
}))

router.post('/candidates/:id/select', authorize(...hrRoles), asyncHandler(async (req,res) => { const candidate=await Candidate.findById(req.params.id); if(!candidate) throw new HttpError(404,'Candidate not found'); const interviews=await Interview.find({candidate:candidate._id,status:{$ne:'Cancelled'}}).select('_id status');if(!interviews.length||interviews.some(interview=>interview.status!=='Completed'))throw new HttpError(409,'Complete all required interview rounds before selection');const feedbackInterviewIds=await InterviewFeedback.distinct('interview',{candidate:candidate._id,interview:{$in:interviews.map(interview=>interview._id)}});if(feedbackInterviewIds.length<interviews.length)throw new HttpError(409,'Submit feedback for every completed interview before selecting this candidate'); candidate.selectedDetails=req.body; candidate.currentStage='Selected'; await candidate.save(); await recordActivity(req,{action:'Candidate Selected',candidate:candidate._id,message:`Candidate selected by ${req.user.firstName} ${req.user.lastName}`}); res.json({success:true,data:candidate}) }))
router.post('/candidates/:id/reject', authorize(...hrRoles), asyncHandler(async (req,res) => { const input=z.object({reason:z.string().min(2),remarks:optionalString,sendEmail:z.boolean().optional()}).parse(req.body),candidate=await Candidate.findById(req.params.id); if(!candidate) throw new HttpError(404,'Candidate not found'); candidate.currentStage='Rejected'; candidate.status='Rejected'; candidate.rejection={...input,rejectedBy:req.user._id,rejectedAt:new Date()}; await candidate.save(); await recordActivity(req,{action:'Candidate Rejected',candidate:candidate._id,message:`Candidate rejected: ${input.reason}`}); res.json({success:true,data:candidate}) }))

router.get('/offers', authorize(...hrRoles), asyncHandler(async (_req,res) => { const offers=await OfferLetter.find().allowDiskUse(true).populate('candidate','candidateCode firstName lastName email position department').populate('approvedBy submittedBy','firstName lastName').sort({updatedAt:-1}); res.json({success:true,data:offers.filter(offer=>offer.candidate)}) }))
router.get('/offers/:id', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id).populate('candidate').populate('approvedBy submittedBy','firstName lastName'); if(!offer) throw new HttpError(404,'Offer not found'); res.json({success:true,data:offer}) }))
router.post('/offers', authorize(...hrRoles), asyncHandler(async (req,res) => { const candidate=await Candidate.findById(req.body.candidate); if(!candidate) throw new HttpError(404,'Candidate not found'); if(!['Selected','Offer Draft'].includes(candidate.currentStage)) throw new HttpError(409,'Candidate must be selected before creating an offer'); const offer=await OfferLetter.create({...req.body,offerCode:`OFF-${Date.now().toString().slice(-7)}`,status:'Draft'}); candidate.currentStage='Offer Draft'; await candidate.save(); await recordActivity(req,{action:'Offer Draft Created',candidate:candidate._id,offer:offer._id,message:'Offer draft created'}); res.status(201).json({success:true,data:offer}) }))
router.put('/offers/:id', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id); if(!offer) throw new HttpError(404,'Offer not found'); if(!['Draft','Changes Requested'].includes(offer.status)) throw new HttpError(409,'Only draft or returned offers can be edited'); Object.assign(offer,req.body); if(offer.status==='Changes Requested'){offer.status='Draft';offer.version+=1} await offer.save(); res.json({success:true,data:offer}) }))
router.post('/offers/:id/generate', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id).populate('candidate').select('+pdfData'); if(!offer) throw new HttpError(404,'Offer not found'); const organization=await OrganizationProfile.findOne({singletonKey:'organization'}); offer.pdfData=await generateOfferPdf(offer,offer.candidate,organization||{}); offer.pdfFileName=`${offer.candidate.firstName}_${offer.candidate.lastName}_Offer_Letter.pdf`; await offer.save(); await recordActivity(req,{action:'Offer PDF Generated',candidate:offer.candidate._id,offer:offer._id,message:'Offer PDF generated'}); res.json({success:true,data:{id:offer.id,fileName:offer.pdfFileName,status:offer.status}}) }))
router.get('/offers/:id/pdf', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id).select('+pdfData'); if(!offer?.pdfData) throw new HttpError(404,'Generate the offer PDF first'); res.set({'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${offer.pdfFileName}"`,'Cache-Control':'private, no-store'}).send(offer.pdfData) }))
router.post('/offers/:id/submit-for-approval', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id); if(!offer) throw new HttpError(404,'Offer not found'); if(!['Draft','Changes Requested'].includes(offer.status)) throw new HttpError(409,'This offer cannot be submitted'); offer.status='Pending Super Admin Approval'; offer.submittedBy=req.user._id; offer.submittedAt=new Date(); await offer.save(); await OfferApproval.create({offer:offer._id,candidate:offer.candidate,version:offer.version,submittedBy:req.user._id}); await Candidate.findByIdAndUpdate(offer.candidate,{currentStage:'Pending Super Admin Approval'}); await notifyRoles(User,['super_admin','admin'],{type:'Offer submitted for approval',title:'Offer approval required',message:`${offer.offerCode} requires review`,candidate:offer.candidate,offer:offer._id}); await recordActivity(req,{action:'Offer Submitted for Approval',candidate:offer.candidate,offer:offer._id,message:'Offer sent for Admin approval'}); res.json({success:true,data:offer}) }))
router.post('/offers/:id/send', authorize(...hrRoles), asyncHandler(async (req,res) => { const offer=await OfferLetter.findById(req.params.id).populate('candidate').select('+pdfData'); if(!offer) throw new HttpError(404,'Offer not found'); if(offer.status!=='Approved') throw new HttpError(409,'Only an approved offer can be sent'); if(offer.sentAt) throw new HttpError(409,'This offer has already been sent'); if(!offer.pdfData) offer.pdfData=await generateOfferPdf(offer,offer.candidate,await OrganizationProfile.findOne({singletonKey:'organization'})||{}); const {token,hash}=createPublicOfferToken(); const publicUrl=`${env.clientUrl}/public/offers/${token}`; const company=(await OrganizationProfile.findOne({singletonKey:'organization'}))?.companyName||'Our company'; const html=`<div style="font-family:Arial,sans-serif;color:#17213a;line-height:1.7"><h2>Employment Offer – ${offer.designation}</h2><p>Dear ${offer.candidate.firstName},</p><p>We are pleased to offer you the position of <strong>${offer.designation}</strong> with ${company}.</p><p>Please review the approved offer letter attached and <a href="${publicUrl}" style="color:#187b72;font-weight:bold">accept or decline your offer securely</a>.</p><p>Regards,<br>Human Resources<br>${company}</p></div>`; let providerId='development-simulated'; if(!(env.nodeEnv==='development'&&offer.candidate.email.endsWith('.local'))) providerId=await sendGraphEmail({recipient:offer.candidate.email,subject:`Employment Offer – ${offer.designation} at ${company}`,html,attachments:[{name:offer.pdfFileName||'Offer_Letter.pdf',contentType:'application/pdf',content:offer.pdfData}]}); offer.status='Sent'; offer.sentBy=req.user._id; offer.sentAt=new Date(); offer.sentTo=offer.candidate.email; offer.emailProviderMessageId=providerId; offer.secureTokenHash=hash; offer.tokenExpiresAt=new Date(Date.now()+14*24*60*60*1000); await offer.save(); await Candidate.findByIdAndUpdate(offer.candidate._id,{currentStage:'Offer Sent'}); await CandidateCommunication.create({candidate:offer.candidate._id,offer:offer._id,type:'Offer Email',recipient:offer.candidate.email,subject:`Employment Offer – ${offer.designation}`,status:'Sent',providerMessageId:providerId,sentBy:req.user._id}); await recordActivity(req,{action:'Offer Email Sent',candidate:offer.candidate._id,offer:offer._id,message:'Approved offer emailed to candidate'}); const responseOffer=offer.toObject(); delete responseOffer.pdfData; res.json({success:true,data:{offer:responseOffer,developmentAcceptanceUrl:providerId==='development-simulated'?publicUrl:undefined}}) }))

router.get('/offer-approvals', authorize('super_admin'), asyncHandler(async (_req,res) => { const items=await OfferApproval.find().allowDiskUse(true).populate({path:'offer',populate:{path:'candidate',select:'candidateCode firstName lastName email position department expectedCTC'}}).populate('submittedBy reviewedBy','firstName lastName').sort({createdAt:-1}); res.json({success:true,data:items.filter(item=>item.offer?.candidate)}) }))
router.get('/offer-approvals/:id', authorize('super_admin'), asyncHandler(async (req,res) => { const approval=await OfferApproval.findById(req.params.id).populate({path:'offer',populate:{path:'candidate'}}).populate('submittedBy reviewedBy','firstName lastName'); if(!approval) throw new HttpError(404,'Approval request not found'); res.json({success:true,data:approval}) }))
for(const action of ['approve','request-changes','reject']) router.post(`/offer-approvals/:id/${action}`,authorize('super_admin'),asyncHandler(async(req,res)=>{const approval=await OfferApproval.findById(req.params.id);if(!approval||approval.status!=='Pending')throw new HttpError(409,'This approval request is no longer pending');const offer=await OfferLetter.findById(approval.offer);if(!offer||offer.status!=='Pending Super Admin Approval')throw new HttpError(409,'Offer is not awaiting approval');const remarks=String(req.body.remarks||'');if(action!=='approve'&&!remarks)throw new HttpError(422,'Remarks are required');approval.reviewedBy=req.user._id;approval.reviewedAt=new Date();approval.remarks=remarks;if(action==='approve'){approval.status='Approved';offer.status='Approved';offer.approvedBy=req.user._id;offer.approvedAt=new Date();offer.approvalRemarks=remarks;offer.immutableSnapshot=offer.toObject();await Candidate.findByIdAndUpdate(offer.candidate,{currentStage:'Approved'})}else if(action==='request-changes'){approval.status='Changes Requested';offer.status='Changes Requested';offer.changesRequestedBy=req.user._id;offer.changesRequestedAt=new Date();offer.changeRemarks=remarks;await Candidate.findByIdAndUpdate(offer.candidate,{currentStage:'Offer Draft'})}else{approval.status='Rejected';offer.status='Rejected';offer.rejectedBy=req.user._id;offer.rejectedAt=new Date();offer.rejectionReason=remarks;await Candidate.findByIdAndUpdate(offer.candidate,{currentStage:'Offer Rejected'})}await Promise.all([approval.save(),offer.save(),Notification.create({recipient:offer.submittedBy,type:`Offer ${approval.status}`,title:`Offer ${approval.status}`,message:remarks||`${offer.offerCode} was approved`,candidate:offer.candidate,offer:offer._id}),recordActivity(req,{action:`Offer ${approval.status}`,candidate:offer.candidate,offer:offer._id,message:remarks||`Offer ${approval.status}`})]);res.json({success:true,data:{approval,offer}})}))

router.get('/offer-templates', authorize(...hrRoles), asyncHandler(async (_req,res)=>res.json({success:true,data:await OfferTemplate.find().allowDiskUse(true).sort({createdAt:-1})})))
router.post('/offer-templates', authorize('super_admin'), asyncHandler(async (req,res)=>res.status(201).json({success:true,data:await OfferTemplate.create({...req.body,createdBy:req.user._id})})))
router.get('/job-openings', authorize(...hrRoles), asyncHandler(async (_req,res)=>res.json({success:true,data:await JobOpening.find().allowDiskUse(true).sort({createdAt:-1})})))
router.post('/job-openings', authorize(...hrRoles), asyncHandler(async (req,res)=>res.status(201).json({success:true,data:await JobOpening.create(req.body)})))
router.put('/job-openings/:id', authorize(...hrRoles), asyncHandler(async (req,res)=>{const item=await JobOpening.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true});if(!item)throw new HttpError(404,'Job opening not found');res.json({success:true,data:item})}))
router.delete('/job-openings/:id', authorize(...hrRoles), asyncHandler(async (req,res)=>{const item=await JobOpening.findByIdAndDelete(req.params.id);if(!item)throw new HttpError(404,'Job opening not found');res.json({success:true,data:{message:'Job opening deleted successfully'}})}))

// --- Open Positions alias (matching frontend Recruitment.jsx naming) ---
// Translates frontend form field names ↔ JobOpening model fields.
// Frontend sends: position, workLocation, minCTC/maxCTC, noticePeriodDays,
//                 mandatorySkills/goodToHaveSkills as plain string[].
// Model expects:   title,  location,   minAnnualCTC/maxAnnualCTC,
//                  acceptableNoticeDays, mandatorySkills as {name,weight}[].
const MONGODB_OID_RE = /^[0-9a-fA-F]{24}$/;
function looksLikeObjectId(s) {
  if (s == null) return false;
  const v = String(s).trim();
  if (v.length !== 24) return false;
  return MONGODB_OID_RE.test(v);
}
function extractObjectIdRefOrUndef(raw) {
  // For mongoose ref fields (e.g. hiringManager: User ObjectId).
  // Return undefined unless we got a clean valid 24-hex ObjectId,
  // so mongoose never tries "Cast to ObjectId failed for value..." 422.
  if (raw == null) return undefined;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (looksLikeObjectId(t)) return t;
    return undefined;
  }
  if (typeof raw === 'object') {
    const candidates = [raw._id, raw.id, raw.value, raw.userId, raw.user];
    for (const cand of candidates) {
      if (cand == null) continue;
      if (typeof cand === 'object') {
        if (cand._id && looksLikeObjectId(cand._id)) return String(cand._id);
        if (cand.id && looksLikeObjectId(cand.id)) return String(cand.id);
        continue;
      }
      if (looksLikeObjectId(cand)) return String(cand).trim();
    }
  }
  return undefined;
}
function extractDisplayStringOrUndef(raw) {
  // For mongoose STRING fields (department, location — NOT refs).
  // Priority: human display name > any ObjectId hex / value.
  if (raw == null) return undefined;
  if (typeof raw === 'string') {
    const t = raw.trim();
    return t.length > 0 ? t : undefined;
  }
  if (typeof raw === 'object') {
    const displayCandidates = [
      raw.departmentName, raw.department_name,
      raw.locationName, raw.location_name,
      raw.displayName, raw.label, raw.name,
      raw.text, raw.title, raw.value,
      raw._id, raw.id,
    ];
    for (const cand of displayCandidates) {
      if (cand == null) continue;
      const t = String(cand).trim();
      if (t.length > 0) return t;
    }
  }
  const t = String(raw).trim();
  return t.length > 0 ? t : undefined;
}
function mapStatusToEnum(statusRaw) {
  if (statusRaw == null) return undefined;
  const s = String(statusRaw).trim();
  if (!s) return undefined;
  const legal = ['Open', 'On Hold', 'Closed', 'Filled'];
  if (legal.includes(s)) return s;
  const low = s.toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  for (const allowed of legal) {
    if (allowed.toLowerCase() === low) return allowed;
  }
  return s; // if unsupported, mongoose will still accept because default fallback set below
}
function frontendToJobOpening(body) {
  const mandatory = Array.isArray(body?.mandatorySkills)
    ? body.mandatorySkills.map((s) => (s && typeof s === 'object')
        ? { name: String(s?.name || '').trim(), weight: Number.isFinite(Number(s?.weight)) ? Number(s.weight) : 10 }
        : { name: String(s || '').trim(), weight: 10 })
    .filter((o) => Boolean(o.name))
    : [];
  const good = Array.isArray(body?.goodToHaveSkills)
    ? body.goodToHaveSkills.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const minExp = Number(body?.minExperience);
  const maxExp = Number(body?.maxExperience);
  const openings = Number(body?.openings);
  const status = mapStatusToEnum(body?.status) || 'Open';
  const payload = {
    code: extractDisplayStringOrUndef(body?.code),
    title: extractDisplayStringOrUndef(body?.position || body?.title),
    department: extractDisplayStringOrUndef(body?.department),
    designation: extractDisplayStringOrUndef(body?.designation),
    employmentType: extractDisplayStringOrUndef(body?.employmentType),
    location: extractDisplayStringOrUndef(body?.workLocation || body?.location),
    hiringManager: extractObjectIdRefOrUndef(body?.hiringManager),
    openings: Number.isFinite(openings) && openings > 0 ? Math.floor(openings) : 1,
    status,
    minExperience: Number.isFinite(minExp) && minExp >= 0 ? minExp : undefined,
    maxExperience: Number.isFinite(maxExp) && maxExp >= 0 ? maxExp : undefined,
    minAnnualCTC: (Number.isFinite(Number(body?.minCTC)) && Number(body?.minCTC) >= 0)
      ? Number(body.minCTC)
      : ((Number.isFinite(Number(body?.minAnnualCTC)) && Number(body?.minAnnualCTC) >= 0) ? Number(body.minAnnualCTC) : undefined),
    maxAnnualCTC: (Number.isFinite(Number(body?.maxCTC)) && Number(body?.maxCTC) >= 0)
      ? Number(body.maxCTC)
      : ((Number.isFinite(Number(body?.maxAnnualCTC)) && Number(body?.maxAnnualCTC) >= 0) ? Number(body.maxAnnualCTC) : undefined),
    acceptableNoticeDays: (Number.isFinite(Number(body?.noticePeriodDays)) && Number(body?.noticePeriodDays) >= 0)
      ? Number(body.noticePeriodDays)
      : ((Number.isFinite(Number(body?.acceptableNoticeDays)) && Number(body?.acceptableNoticeDays) >= 0) ? Number(body.acceptableNoticeDays) : undefined),
    mandatorySkills: mandatory,
    goodToHaveSkills: good,
    description: extractDisplayStringOrUndef(body?.description || body?.jobDescription),
    qualificationRequired: extractDisplayStringOrUndef(body?.qualificationRequired),
  };
  for (const k of Object.keys(payload)) if (payload[k] === undefined) delete payload[k];
  return payload;
}
function getMongooseErrorDetails(err) {
  if (err && err.name === 'ValidationError' && err.errors) {
    const details = Object.keys(err.errors).map((path) => ({
      path: [path],
      message: err.errors[path]?.message || `Invalid value for ${path}`,
    }));
    return {
      message: details[0]?.message || err.message || 'Invalid form input',
      details,
    };
  }
  if (err && err.name === 'CastError') {
    const path = err.path || 'unknown';
    const kind = err.kind || 'ObjectId';
    return {
      message: `Invalid value for "${path}" (expected ${kind}). Please select a valid option from the dropdown.`,
      details: [{ path: [path], message: `Cast to ${kind} failed at ${path}` }],
    };
  }
  return {
    message: (err && err.message) || 'Invalid form input',
    details: err && err.details ? err.details : undefined,
  };
}
function jobOpeningToFrontend(doc) {
  if (!doc) return doc;
  const obj = (doc && doc.toObject ? doc.toObject() : JSON.parse(JSON.stringify(doc || {})));
  const mandatory = Array.isArray(obj.mandatorySkills)
    ? obj.mandatorySkills.map((s) => (s && typeof s === 'object' ? (s.name || '') : String(s || ''))).filter(Boolean)
    : [];
  return {
    ...obj,
    id: obj._id || obj.id,
    position: obj.position || obj.title,
    workLocation: obj.workLocation || obj.location,
    minCTC: obj.minCTC ?? obj.minAnnualCTC,
    maxCTC: obj.maxCTC ?? obj.maxAnnualCTC,
    noticePeriodDays: obj.noticePeriodDays ?? obj.acceptableNoticeDays,
    mandatorySkills: mandatory,
    goodToHaveSkills: Array.isArray(obj.goodToHaveSkills) ? obj.goodToHaveSkills : [],
    allocatedCandidates: Array.isArray(obj.allocatedCandidates) ? obj.allocatedCandidates : [],
    allocatedCount: Number(obj.allocatedCount ?? (Array.isArray(obj.allocatedCandidates) ? obj.allocatedCandidates.length : 0)) || 0,
    activeCandidatesCount: Number(obj.activeCandidatesCount ?? 0) || 0,
    filledVsOpenings: typeof obj.filledVsOpenings === 'string' ? obj.filledVsOpenings : (() => {
      const active = Number(obj.activeCandidatesCount ?? 0);
      const headcount = Number(obj.openings || obj.headcount || 1);
      return `${active}/${headcount > 0 ? headcount : 1}`;
    })(),
  };
}
router.get('/open-positions', authorize(...hrRoles), asyncHandler(async (_req,res)=>{
  const docs = await JobOpening.find().allowDiskUse(true).sort({ createdAt: -1 }).lean();
  const openingIds = docs.map(d => d._id).filter(Boolean);
  let byOpening = new Map();
  if (openingIds.length) {
    const rows = await Candidate.find({ jobOpening: { $in: openingIds } }, 'jobOpening firstName lastName currentStage status email').lean();
    for (const r of rows) {
      const key = String(r.jobOpening);
      if (!byOpening.has(key)) byOpening.set(key, []);
      byOpening.get(key).push({
        _id: r._id,
        firstName: r.firstName,
        lastName: r.lastName,
        currentStage: r.currentStage || "New Candidate",
        status: r.status || "Active",
        email: r.email,
      });
    }
  }
  const enriched = docs.map(doc => {
    const arr = byOpening.get(String(doc._id)) || [];
    const headcount = Number(doc.openings || doc.headcount || 1) || 1;
    const activeCount = arr.filter(c => c.status !== "Rejected").length;
    return jobOpeningToFrontend({
      ...doc,
      allocatedCandidates: arr,
      allocatedCount: arr.length,
      activeCandidatesCount: activeCount,
      filledVsOpenings: `${activeCount}/${headcount}`,
    });
  });
  res.json({ success: true, data: enriched });
}));
router.post('/open-positions', authorize(...hrRoles), asyncHandler(async (req,res)=>{
  const body = (req.body && typeof req.body === 'object') ? req.body : {};
  const payload = frontendToJobOpening(body);
  try {
    const created = await JobOpening.create(payload);
    res.status(201).json({ success: true, data: jobOpeningToFrontend(created) });
  } catch (err) {
    const fmt = getMongooseErrorDetails(err);
    throw new HttpError(422, fmt.message, fmt.details ? { details: fmt.details } : undefined);
  }
}));
router.put('/open-positions/:id', authorize(...hrRoles), asyncHandler(async (req,res)=>{
  const body = (req.body && typeof req.body === 'object') ? req.body : {};
  const patch = frontendToJobOpening(body);
  for (const key of Object.keys(patch)) if (patch[key] === undefined) delete patch[key];
  if (Object.keys(patch).length === 0) {
    const unchanged = await JobOpening.findById(req.params.id);
    if (!unchanged) throw new HttpError(404, 'Open position not found');
    return res.json({ success: true, data: jobOpeningToFrontend(unchanged) });
  }
  try {
    const updated = await JobOpening.findByIdAndUpdate(req.params.id, patch, { new:true, runValidators:true, context:'query' });
    if (!updated) throw new HttpError(404, 'Open position not found');
    res.json({ success: true, data: jobOpeningToFrontend(updated) });
  } catch (err) {
    const fmt = getMongooseErrorDetails(err);
    throw new HttpError(422, fmt.message, fmt.details ? { details: fmt.details } : undefined);
  }
}));
router.delete('/open-positions/:id', authorize(...hrRoles), asyncHandler(async (req,res)=>{
  const removed = await JobOpening.findByIdAndDelete(req.params.id);
  if (!removed) throw new HttpError(404, 'Open position not found');
  res.json({ success: true, data: { message: 'Open position deleted successfully' } });
}))
router.get('/reports/summary', authorize('super_admin'), asyncHandler(async (_req,res)=>{const [sources,departments,stages]=await Promise.all([Candidate.aggregate([{$group:{_id:'$source',count:{$sum:1}}}],{allowDiskUse:true}),Candidate.aggregate([{$group:{_id:'$department',count:{$sum:1}}}],{allowDiskUse:true}),Candidate.aggregate([{$group:{_id:'$currentStage',count:{$sum:1}}}],{allowDiskUse:true})]);res.json({success:true,data:{sources,departments,stages}})}))
router.get('/settings', authorize('super_admin'), asyncHandler(async (_req,res)=>res.json({success:true,data:await RecruitmentSetting.find()})))
router.put('/settings/:key', authorize('super_admin'), asyncHandler(async (req,res)=>res.json({success:true,data:await RecruitmentSetting.findOneAndUpdate({key:req.params.key},{value:req.body.value,updatedBy:req.user._id},{new:true,upsert:true})})))
router.get('/notifications', asyncHandler(async (req,res)=>res.json({success:true,data:await Notification.find({recipient:req.user._id}).allowDiskUse(true).sort({createdAt:-1}).limit(50)})))
router.post('/candidates/:id/start-onboarding', authorize(...hrRoles), asyncHandler(async (req,res)=>{const candidate=await Candidate.findById(req.params.id);if(!candidate)throw new HttpError(404,'Candidate not found');if(candidate.currentStage!=='Offer Accepted')throw new HttpError(409,'The candidate must accept the offer first');const offer=await OfferLetter.findOne({candidate:candidate._id,status:'Accepted'}).allowDiskUse(true).sort({version:-1});const employee=await Employee.create({employeeCode:`EMP-${Date.now().toString().slice(-6)}`,firstName:candidate.firstName,middleName:candidate.middleName,lastName:candidate.lastName,dateOfBirth:candidate.dateOfBirth,officialEmail:candidate.email,personalEmail:candidate.email,mobile:candidate.mobile,profilePhoto:candidate.photo,department:offer?.department||candidate.department,designation:offer?.designation||candidate.position,workLocation:offer?.workLocation||candidate.workLocation,joiningDate:offer?.joiningDate||candidate.expectedJoiningDate,employmentType:String(offer?.employmentType||candidate.employmentType).toLowerCase().replace('internship','intern'),employeeStatus:'inactive',manager:null,user:null});candidate.currentStage='Onboarding Pending';candidate.onboardingEmployee=employee._id;await candidate.save();await recordActivity(req,{action:'Candidate Converted to Employee',candidate:candidate._id,message:'Employee onboarding draft created'});res.status(201).json({success:true,data:employee})}))

export default router
