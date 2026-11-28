import { PrismaClient, RoleName, BatchStatus, CandidateBatchStatus, CertificateStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding initial SkillPass data for all roles...');

  const commonPasswordHash = await bcrypt.hash('password123', 10);

  // 1. Roles
  const roles = [
    { name: RoleName.STATE_ADMIN, description: 'State Level Administrator', permissions: ['*'] },
    { name: RoleName.DISTRICT_OFFICER, description: 'District Level Verification Officer', permissions: ['batch:review:district', 'batch:approve:district'] },
    { name: RoleName.QUALITY_OFFICER, description: 'Quality & Inspection Officer', permissions: ['batch:review:quality', 'batch:approve:quality'] },
    { name: RoleName.TRAINING_CENTRE, description: 'Training Centre Operator', permissions: ['batch:create', 'batch:edit', 'candidate:upload'] },
    { name: RoleName.TRAINING_CENTRE_ADMIN, description: 'Training Centre Administrator', permissions: ['batch:create', 'batch:edit', 'candidate:upload'] },
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: {},
      create: r,
    });
  }

  // 2. Districts (Central and Northern)
  const district = await prisma.district.upsert({
    where: { code: 'DST-CENTRAL-01' },
    update: {},
    create: {
      name: 'Central Capital District',
      code: 'DST-CENTRAL-01',
      state: 'State Skill Development Mission',
    },
  });

  const district2 = await prisma.district.upsert({
    where: { code: 'DST-NORTH-02' },
    update: {},
    create: {
      name: 'Northern Coastal District',
      code: 'DST-NORTH-02',
      state: 'State Skill Development Mission',
    },
  });

  // 3. Training Centres
  const tc = await prisma.trainingCentre.upsert({
    where: { code: 'TC-SKILL-101' },
    update: {},
    create: {
      name: 'National Vocational Institute (TC-101)',
      code: 'TC-SKILL-101',
      districtId: district.id,
      address: 'Plot 42, Innovation Campus, Sector 9',
      pincode: '560001',
      contactEmail: 'tc101@skillpass.edu',
      contactPhone: '+91 98765 43210',
      accreditationNo: 'ACCR-2024-8842',
    },
  });

  const tc2 = await prisma.trainingCentre.upsert({
    where: { code: 'TC-SKILL-201' },
    update: {},
    create: {
      name: 'Coastal Polytechnic Institute (TC-201)',
      code: 'TC-SKILL-201',
      districtId: district2.id,
      address: 'Plot 77, Maritime Road, North Harbour',
      pincode: '530002',
      contactEmail: 'tc201@skillpass.edu',
      contactPhone: '+91 98765 43221',
      accreditationNo: 'ACCR-2024-9921',
    },
  });

  // 4. Role Users:
  // TC 1 Admin
  const tcUser = await prisma.user.upsert({
    where: { email: 'tcadmin@skillpass.edu' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'tcadmin@skillpass.edu',
      fullName: 'Vikram Sharma (TC Director)',
      phone: '+91 98765 43210',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });

  const tcRole = await prisma.role.findUnique({ where: { name: RoleName.TRAINING_CENTRE_ADMIN } });
  if (tcRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: tcUser.id, roleId: tcRole.id } },
      update: {},
      create: { userId: tcUser.id, roleId: tcRole.id },
    });
  }

  await prisma.trainingCentreUser.upsert({
    where: { userId_trainingCentreId: { userId: tcUser.id, trainingCentreId: tc.id } },
    update: {},
    create: {
      userId: tcUser.id,
      trainingCentreId: tc.id,
      designation: 'Centre Director & Head of Admissions',
      isPrimaryContact: true,
    },
  });

  // TC 2 Admin
  const tc2User = await prisma.user.upsert({
    where: { email: 'tc2admin@skillpass.edu' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'tc2admin@skillpass.edu',
      fullName: 'Anil Sengupta (Coastal TC Director)',
      phone: '+91 98765 43222',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });

  if (tcRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: tc2User.id, roleId: tcRole.id } },
      update: {},
      create: { userId: tc2User.id, roleId: tcRole.id },
    });
  }

  await prisma.trainingCentreUser.upsert({
    where: { userId_trainingCentreId: { userId: tc2User.id, trainingCentreId: tc2.id } },
    update: {},
    create: {
      userId: tc2User.id,
      trainingCentreId: tc2.id,
      designation: 'Coastal Centre Director',
      isPrimaryContact: true,
    },
  });

  // District Officer 1 (Central Capital District)
  const doUser = await prisma.user.upsert({
    where: { email: 'do@skillpass.gov.in' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'do@skillpass.gov.in',
      fullName: 'Rajesh Nair (District Officer - Central)',
      phone: '+91 98765 43211',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });
  const doRole = await prisma.role.findUnique({ where: { name: RoleName.DISTRICT_OFFICER } });
  if (doRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: doUser.id, roleId: doRole.id } },
      update: {},
      create: { userId: doUser.id, roleId: doRole.id },
    });
  }
  await prisma.userDistrictAssignment.upsert({
    where: { userId_districtId: { userId: doUser.id, districtId: district.id } },
    update: { isActive: true },
    create: {
      userId: doUser.id,
      districtId: district.id,
      assignedBy: 'STATE_ADMIN',
      isActive: true,
    },
  });

  // District Officer 2 (Northern Coastal District)
  const doUser2 = await prisma.user.upsert({
    where: { email: 'do2@skillpass.gov.in' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'do2@skillpass.gov.in',
      fullName: 'Sunita Rao (District Officer - North)',
      phone: '+91 98765 43219',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });
  if (doRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: doUser2.id, roleId: doRole.id } },
      update: {},
      create: { userId: doUser2.id, roleId: doRole.id },
    });
  }
  await prisma.userDistrictAssignment.upsert({
    where: { userId_districtId: { userId: doUser2.id, districtId: district2.id } },
    update: { isActive: true },
    create: {
      userId: doUser2.id,
      districtId: district2.id,
      assignedBy: 'STATE_ADMIN',
      isActive: true,
    },
  });

  // Quality Officer
  const qoUser = await prisma.user.upsert({
    where: { email: 'qo@skillpass.gov.in' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'qo@skillpass.gov.in',
      fullName: 'Dr. Meenakshi Sundaram (Quality Officer)',
      phone: '+91 98765 43212',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });
  const qoRole = await prisma.role.findUnique({ where: { name: RoleName.QUALITY_OFFICER } });
  if (qoRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: qoUser.id, roleId: qoRole.id } },
      update: {},
      create: { userId: qoUser.id, roleId: qoRole.id },
    });
  }

  // State Admin
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@skillpass.gov.in' },
    update: { passwordHash: commonPasswordHash, status: 'ACTIVE' },
    create: {
      email: 'admin@skillpass.gov.in',
      fullName: 'Ananya Deshmukh (State Director)',
      phone: '+91 98765 43213',
      passwordHash: commonPasswordHash,
      status: 'ACTIVE',
    },
  });
  const adminRole = await prisma.role.findUnique({ where: { name: RoleName.STATE_ADMIN } });
  if (adminRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: adminUser.id, roleId: adminRole.id } },
      update: {},
      create: { userId: adminUser.id, roleId: adminRole.id },
    });
  }

  // Partner API Key
  await prisma.partnerApiKey.upsert({
    where: { apiKey: 'sk_live_partner_nep_2026_skillpass' },
    update: { isActive: true },
    create: {
      partnerName: 'National Employment Portal & Skill Registry',
      apiKey: 'sk_live_partner_nep_2026_skillpass',
      isActive: true,
    },
  });

  // 5. Courses with Rule Version 1
  const courses = [
    {
      code: 'CS-FSWD-101',
      title: 'Full Stack Web Development & Cloud Deployment',
      description: 'Comprehensive 400-hour vocational course covering PERN stack, modern UI, and REST APIs.',
      durationHours: 400,
      minPassingMarks: 50.0,
      minAttendancePct: 75.0,
      hasPractical: true,
    },
    {
      code: 'ENG-SOLAR-202',
      title: 'Solar PV Technician & Grid Integration',
      description: 'Renewable energy skill training with safety certifications and field installation.',
      durationHours: 320,
      minPassingMarks: 45.0,
      minAttendancePct: 80.0,
      hasPractical: true,
    },
    {
      code: 'DATA-ANLY-303',
      title: 'Data Analytics & Business Intelligence',
      description: 'Practical training on SQL, Python data engineering, and dashboard reporting.',
      durationHours: 350,
      minPassingMarks: 50.0,
      minAttendancePct: 75.0,
      hasPractical: true,
    },
  ];

  const createdCourses = [];
  for (const c of courses) {
    const course = await prisma.course.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });

    await prisma.courseRule.upsert({
      where: { courseId_version: { courseId: course.id, version: 1 } },
      update: {},
      create: {
        courseId: course.id,
        version: 1,
        minAttendancePct: c.minAttendancePct,
        minPassingMarks: c.minPassingMarks,
        maxMarks: 100.0,
        requiresDob: false,
        isActive: true,
      },
    });

    createdCourses.push(course);
  }

  // 6. Seed Batches & Candidates across Districts
  const fswdCourse = createdCourses.find((c) => c.code === 'CS-FSWD-101');
  const solarCourse = createdCourses.find((c) => c.code === 'ENG-SOLAR-202');

  const fswdRule = await prisma.courseRule.findUnique({
    where: { courseId_version: { courseId: fswdCourse.id, version: 1 } },
  });
  const solarRule = await prisma.courseRule.findUnique({
    where: { courseId_version: { courseId: solarCourse.id, version: 1 } },
  });

  // Batch 1 in District 1 (under TC-SKILL-101 -> Central District)
  const b1 = await prisma.batch.upsert({
    where: { batchNumber: 'TC101-FSWD-2026-B1' },
    update: {},
    create: {
      batchNumber: 'TC101-FSWD-2026-B1',
      name: 'Full Stack Web Development - Batch 1',
      trainingCentreId: tc.id,
      courseId: fswdCourse.id,
      courseRuleId: fswdRule?.id,
      courseRuleVersion: 1,
      startDate: new Date('2026-01-10'),
      endDate: new Date('2026-04-10'),
      status: BatchStatus.SUBMITTED_TO_DISTRICT,
      totalCandidates: 2,
      passedCandidates: 1,
      ineligibleCandidates: 1,
      invalidCandidates: 0,
    },
  });

  // Candidate for Aarav Patel in B1 (Eligible)
  const candAarav = await prisma.batchCandidate.upsert({
    where: { id: 'aarav-patel-b1-seed-id' },
    update: {
      candidateProfileId: candProfile.id,
    },
    create: {
      id: 'aarav-patel-b1-seed-id',
      batchId: b1.id,
      candidateProfileId: candProfile.id,
      candidateCode: 'CAN-2026-88990',
      candidateName: 'Aarav Patel',
      candidateEmail: 'candidate@skillpass.edu',
      candidatePhone: '+91 91234 56781',
      attendancePct: 92.0,
      theoryMarks: 48.0,
      practicalMarks: 45.0,
      totalMarks: 93.0,
      grade: 'A+',
      isApproved: true,
      dataValidationStatus: 'VALID',
      finalEligibility: 'ELIGIBLE',
      status: CandidateBatchStatus.ELIGIBLE_FOR_CERTIFICATE,
    },
  });

  // Candidate 2 in B1 (Ineligible)
  await prisma.batchCandidate.upsert({
    where: { id: 'ineligible-b1-seed-id' },
    update: {},
    create: {
      id: 'ineligible-b1-seed-id',
      batchId: b1.id,
      candidateCode: 'CAN-2026-88991',
      candidateName: 'Rohan Verma',
      candidateEmail: 'rohan.v@example.com',
      candidatePhone: '+91 91234 56782',
      attendancePct: 55.0,
      theoryMarks: 30.0,
      practicalMarks: 35.0,
      totalMarks: 65.0,
      grade: 'F',
      isApproved: false,
      dataValidationStatus: 'VALID',
      finalEligibility: 'INELIGIBLE',
      failureReasons: ['Attendance 55% is below course threshold of 75%'],
      status: CandidateBatchStatus.ATTENDANCE_FAILED,
    },
  });

  // Certificate for Aarav Patel
  await prisma.certificate.upsert({
    where: { certificateNumber: 'SKP-2026-CERT-001' },
    update: {},
    create: {
      certificateNumber: 'SKP-2026-CERT-001',
      verificationToken: 'vtok-aarav-patel-2026',
      uniqueHash: 'sha256-fswd-aarav-patel-93-2026-cert-hash',
      qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=http://localhost:5173/verify/vtok-aarav-patel-2026',
      pdfUrl: 'https://skillpass.gov.in/certs/SKP-2026-CERT-001.pdf',
      status: CertificateStatus.ISSUED,
      batchId: b1.id,
      batchCandidateId: candAarav.id,
    },
  });

  // Batch 2 in District 2 (under TC-SKILL-201 -> Northern Coastal District)
  const b2 = await prisma.batch.upsert({
    where: { batchNumber: 'TC201-SOLAR-2026-B1' },
    update: {},
    create: {
      batchNumber: 'TC201-SOLAR-2026-B1',
      name: 'Solar PV Technician - Northern Batch 1',
      trainingCentreId: tc2.id,
      courseId: solarCourse.id,
      courseRuleId: solarRule?.id,
      courseRuleVersion: 1,
      startDate: new Date('2026-02-01'),
      endDate: new Date('2026-05-01'),
      status: BatchStatus.SUBMITTED_TO_DISTRICT,
      totalCandidates: 2,
      passedCandidates: 1,
      ineligibleCandidates: 1,
      invalidCandidates: 0,
    },
  });

  // Candidate 1 in B2 (Eligible)
  await prisma.batchCandidate.upsert({
    where: { id: 'manoj-b2-seed-id' },
    update: {},
    create: {
      id: 'manoj-b2-seed-id',
      batchId: b2.id,
      candidateCode: 'CAN-2026-99101',
      candidateName: 'Manoj Kumar',
      candidateEmail: 'manoj.k@example.com',
      candidatePhone: '+91 91234 56791',
      attendancePct: 90.0,
      theoryMarks: 44.0,
      practicalMarks: 42.0,
      totalMarks: 86.0,
      grade: 'A',
      isApproved: true,
      dataValidationStatus: 'VALID',
      finalEligibility: 'ELIGIBLE',
      status: CandidateBatchStatus.ELIGIBLE_FOR_CERTIFICATE,
    },
  });

  // Candidate 2 in B2 (Ineligible)
  await prisma.batchCandidate.upsert({
    where: { id: 'kavita-b2-seed-id' },
    update: {},
    create: {
      id: 'kavita-b2-seed-id',
      batchId: b2.id,
      candidateCode: 'CAN-2026-99102',
      candidateName: 'Kavita Sharma',
      candidateEmail: 'kavita.s@example.com',
      candidatePhone: '+91 91234 56792',
      attendancePct: 42.0,
      theoryMarks: 25.0,
      practicalMarks: 20.0,
      totalMarks: 45.0,
      grade: 'F',
      isApproved: false,
      dataValidationStatus: 'VALID',
      finalEligibility: 'INELIGIBLE',
      failureReasons: ['Attendance 42% is below course threshold of 80%'],
      status: CandidateBatchStatus.ATTENDANCE_FAILED,
    },
  });

  console.log('Seed completed successfully for all roles across multiple districts!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
