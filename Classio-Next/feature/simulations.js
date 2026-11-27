const ClassioSimulations = (() => {
  const schoolDay = '2026-11-25';
  const steps = {
    approve: ['management', 'approvals', 'Review the post', 'Open “Comparing fractions in pictures.” Approve it or request changes with a reason.'],
    parentFeed: ['parent', 'today', 'Check the parent feed', 'Find the approved update in the daily feed. Pending posts stay in the review queue.'],
  };
  const scenarios = [
    {
      id: 'approvals', group: 'Daily operations', title: 'Teacher post approval',
      summary: 'Send an activity back for changes, resubmit it, then approve it for parents.',
      steps: [
        ['teacher', 'posts', 'Check the teacher’s submission', 'Find the fractions activity under Submission history. It is already waiting for review.'],
        steps.approve,
        ['teacher', 'posts', 'Make the requested changes', 'If you returned the post, choose Edit and resubmit, then approve it from School Management.'],
        steps.parentFeed,
      ],
    },
    {
      id: 'attendance', group: 'Daily operations', title: 'Attendance and absence',
      summary: 'Acknowledge a parent’s absence report, mark the register and review its history.',
      steps: [
        ['teacher', 'attendance', 'Acknowledge the absence', 'Anaya’s parent reported an appointment. Acknowledge the report.'],
        ['teacher', 'classes', 'Mark today’s register', 'In the Class 4A register, change Anaya’s status to Absent or Late.'],
        ['parent', 'attendance', 'Check the parent record', 'Look for today’s mark and the acknowledged absence report.'],
        ['management', 'attendance', 'Review the history', 'See who changed the register and check the previous and new values.'],
      ],
      seed: state => {
        state.absences.push({ id: 'practice-absence', date: schoolDay, reason: 'Medical appointment', note: 'Sample report: Anaya may arrive late.', ack: false });
        state.management.attendance[schoolDay].anaya = 'Present';
      },
    },
    {
      id: 'homework', group: 'Parent experience', title: 'Homework checklist',
      summary: 'Open a worksheet, tick it off and see the completion count change.',
      steps: [
        ['parent', 'homework', 'Complete a homework item', 'Open the sample fractions worksheet, then mark the item complete.'],
        ['management', 'today', 'Check completion totals', 'The Homework completed card reflects the new completion.'],
        ['teacher', 'posts', 'Try setting homework', 'Create homework with a due date and submit it for approval.'],
      ],
    },
    {
      id: 'events', group: 'Parent experience', title: 'Events and school notices',
      summary: 'Review a school event, RSVP with permission and check the responses.',
      steps: [
        ['management', 'events', 'Open school events', 'Review the Class reading morning, or create an event for one class or the whole school.'],
        ['parent', 'events', 'RSVP and give permission', 'Choose RSVP yes for the class reading morning, then confirm permission.'],
        ['parent', 'today', 'Read the notice', 'Find the Library reminder in the daily feed and mark it as read.'],
        ['management', 'communications', 'Check the read receipt', 'Find the Library reminder and verify that it has one read receipt.'],
        ['management', 'events', 'Review the RSVP', 'Open View RSVPs on the Class reading morning to see attendance and permission.'],
      ],
      seed: state => state.management.notices.push({ id: 'practice-notice', grade: 'all', title: 'Library reminder', body: 'Please bring your reading book on Monday.' }),
    },
    {
      id: 'clubs', group: 'Daily operations', title: 'Extracurricular sign-ups',
      summary: 'Open a club, enrol a pupil and check the updated roster.',
      steps: [
        ['management', 'clubs', 'Plan a club', 'Review the After-school Art Club and its capacity, or publish your own activity.'],
        ['parent', 'clubs', 'Sign up for a place', 'Select Sign up on the After-school Art Club.'],
        ['management', 'clubs', 'View the updated roster', 'Open the Art Club roster to see the pupil’s sign-up.'],
      ],
    },
    {
      id: 'messages', group: 'Parent experience', title: 'Teacher messages and class groups',
      summary: 'Try a private reply with a subject teacher, then join a class discussion.',
      steps: [
        ['parent', 'messages', 'Message a subject teacher', 'Choose Asha Menon (English) to see the sample conversation or send another message.'],
        ['teacher', 'messages', 'Reply from the teacher’s inbox', 'Select Asha Menon in Teacher inboxes and reply to the family.'],
        ['parent', 'groups', 'Join a class discussion', 'Open Class 4A reading group and leave a sample reply.'],
      ],
      seed: state => {
        state.messages.push({ from: 'parent', author: 'Priya Nair', teacherId: 'm1', body: 'Which story should we read together this week?' });
        state.classio.discussions['sample-group'] = [{ author: 'Meera Joseph', body: 'Any short story your child enjoyed is welcome.' }];
      },
    },
    {
      id: 'growth', group: 'Teaching and setup', title: 'Student growth and support',
      summary: 'Record a classroom observation, approve it for Anaya’s family and track a follow-up.',
      steps: [
        ['teacher', 'growth-create', 'Create an observation', 'Choose Teacher observation and record what Anaya did, her progress and one next step. Save it as a draft.'],
        ['teacher', 'growth-create', 'Review and approve the update', 'Open the observation from Waiting for your review. Approve it to share with Anaya’s family.'],
        ['management', 'growth', 'Check support and follow-up', 'Open Strengths & support to see the Maths case, its assigned teacher and next review date.'],
        ['parent', 'growth', 'View the pupil’s approved updates', 'Explore the observation, goals and subject performance from Anaya’s family view.'],
      ],
    },
    {
      id: 'materials', group: 'Teaching and setup', title: 'Teaching materials and AI recap',
      summary: 'Open teaching notes, create a PDF and draft a recap for review.',
      steps: [
        ['teacher', 'materials', 'Try the teaching workspace', 'Open Fractions and Comparing fractions. Preview teaching notes or create a sample PDF.'],
        ['teacher', 'lesson', 'Draft the AI recap', 'Use Draft recap with AI, review the sample wording and send it for approval.'],
        ['management', 'approvals', 'Review the recap', 'Approve the new Comparing fractions recap so it reaches the parent feed.'],
        steps.parentFeed,
      ],
    },
    {
      id: 'moodle', group: 'Teaching and setup', title: 'Moodle resource sharing',
      summary: 'Load a sample Moodle course resource and share it through approval.',
      steps: [
        ['teacher', 'posts', 'Load and attach a Moodle resource', 'Choose Load Moodle resources. Create a Class 4A homework item and select Fractions practice in the Moodle course resource field.'],
        ['management', 'approvals', 'Approve the homework', 'Review the homework and its simulated Moodle resource before approving.'],
        ['parent', 'homework', 'Open the resource as a parent', 'Find your approved homework and open the simulated Moodle PDF.'],
      ],
    },
    {
      id: 'setup', group: 'Teaching and setup', title: 'Class setup and timetables',
      summary: 'Review teacher assignments, enrol a pupil and compare the timetable views.',
      steps: [
        ['management', 'classes', 'Assign a class teacher', 'Review the staff directory and use Assign teacher for a class.'],
        ['management', 'people', 'Link a pupil and guardian', 'Add a fictional pupil, pick their class and enter a guardian’s name.'],
        ['teacher', 'timetable', 'Compare the teacher’s timetable', 'Expand My timetable to see lessons the teacher teaches across classes.'],
        ['teacher', 'classes', 'Open the main class timetable', 'Expand the Class 4A timetable to see the class’s full day alongside its register.'],
        ['parent', 'timetable', 'Open the child’s timetable', 'Expand the timetable and switch weekdays to check the parent view.'],
      ],
    },
  ];
  const groups = [...new Set(scenarios.map(scenario => scenario.group))];
  const find = id => scenarios.find(scenario => scenario.id === id);
  const roles = { management: 'School management', teacher: 'Teacher', parent: 'Parent' };
  function page(button, active) {
    return `<section class="sim-intro"><p class="eyebrow">Classio review</p><h1>Demo simulations</h1>
      <p>Start with a fictional Class 4A scenario and try it across the real demo screens. Each practice session starts fresh and leaves your regular demo data in place.</p>
      ${active ? button('Return to your running simulation', 'sim-step:' + active.step) : ''}</section>
      ${groups.map(group => `<section class="sim-group"><h2>${group}</h2><div class="sim-grid">${scenarios.filter(scenario => scenario.group === group).map(scenario =>
        `<article class="card sim-card"><h3>${scenario.title}</h3><p>${scenario.summary}</p>${button('Start ' + scenario.title, 'sim-start:' + scenario.id, 'secondary')}</article>`).join('')}</div></section>`).join('')}`;
  }
  function banner(active, button) {
    const { scenario, step } = active;
    const [role, , title, instruction] = scenario.steps[step];
    return `<section class="sim-banner" aria-label="Active simulation">
      <div class="sim-banner-copy"><p class="eyebrow">${scenario.title} · Step ${step + 1} of ${scenario.steps.length} · ${roles[role]}</p>
      <h2 tabindex="-1">${title}</h2><p>${instruction}</p></div>
      <div class="actions sim-controls">${step ? button('Previous step', `sim-step:${step - 1}`) : ''}
      ${step < scenario.steps.length - 1 ? button('Next step', `sim-step:${step + 1}`, 'primary') : button('Finish simulation', 'sim-exit', 'primary')}
      ${step < scenario.steps.length - 1 ? button('Exit simulation', 'sim-exit', 'link') : ''}</div></section>`;
  }
  return { find, page, banner };
})();

export { ClassioSimulations };
