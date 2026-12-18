/* Participant-facing assignment sheets. NO answers here - this file is public. */
window.ASSIGNMENTS = [
  {
    id: 1, title: 'Duplicate beneficiaries in welfare schemes',
    concepts: ['GROUP BY', 'HAVING', 'COUNT', 'analytic functions', 'self-join'],
    tasks: [
      'Find people registered more than once in the SAME scheme.',
      'Find duplicate benefit payments (same person, scheme and month).',
      'List every extra beneficiary ID for a person, keeping the earliest one.',
      'Find possible duplicate persons: same date of birth, similar name AND similar address.',
      'Find payments that differ from the scheme\'s standard benefit amount.'
    ],
    hints: ['COUNT(*) ... GROUP BY person_uid, scheme_id HAVING COUNT(*) > 1',
            'ROW_NUMBER() OVER (PARTITION BY ... ORDER BY approval_date)',
            'Join PERSON_MASTER to itself on dob, gender, district and a.person_uid < b.person_uid; score names with UTL_MATCH.JARO_WINKLER_SIMILARITY'],
    starters: [['Beneficiaries per scheme', 'SELECT scheme_id, COUNT(*) AS registrations\nFROM scheme_beneficiary\nGROUP BY scheme_id\nORDER BY scheme_id']]
  },
  {
    id: 2, title: 'Government employees and relatives receiving benefits',
    concepts: ['INNER JOIN', 'LEFT JOIN', 'EXISTS', 'multi-table joins'],
    tasks: [
      'Which employees are themselves beneficiaries?',
      'Which spouses, children, parents and other relatives of employees are beneficiaries?',
      'Which households (head + relatives) receive more than one scheme?',
      'For each case, test the recorded data against the scheme criteria in SCHEME_MASTER.',
      'Compare an employee\'s declared household income with the annual salary in SALARY_PAYMENT.'
    ],
    hints: ['EMPLOYEE_MASTER.person_uid = SCHEME_BENEFICIARY.person_uid',
            'FAMILY_MEMBER.emp_uid links a relative to the employee; FAMILY_MEMBER.person_uid is the relative\'s own ID',
            'Age at approval: TRUNC(MONTHS_BETWEEN(approval_date, dob) / 12)',
            'Appearing in a scheme is NOT automatically ineligible. Check the criteria.'],
    starters: [['Employee households', 'SELECT e.emp_uid, e.emp_name, f.relation, f.name\nFROM employee_master e\nJOIN family_member f ON f.emp_uid = e.emp_uid\nORDER BY e.emp_uid\nFETCH FIRST 20 ROWS ONLY']]
  },
  {
    id: 3, title: 'Deceased beneficiaries in welfare schemes',
    concepts: ['JOIN', 'date comparison', 'CASE', 'CTE (WITH)'],
    tasks: [
      'List beneficiaries who appear in the death register.',
      'Find payments credited AFTER the date of death.',
      'Find beneficiary records still ACTIVE after death.',
      'Summarise each deceased beneficiary: payments after death, amount, last credit, and a CASE label (paid after death / active but not paid / closed correctly).'
    ],
    hints: ['Join SCHEME_BENEFICIARY to DEATH_REGISTER on person_uid',
            'Compare credit_date with date_of_death and registration_date',
            'Use a CTE for the deceased list, then LEFT JOIN the payments after death'],
    starters: [['Death register', 'SELECT * FROM death_register\nORDER BY date_of_death\nFETCH FIRST 20 ROWS ONLY']]
  },
  {
    id: 4, title: 'Deceased government employees receiving salary',
    concepts: ['JOIN', 'date arithmetic', 'aggregation', 'analytic functions'],
    tasks: [
      'List employees recorded as deceased, with their HR status.',
      'Find salary credited after the date of death.',
      'For each employee: months paid after death and total net amount.',
      'Compare the LAST salary credit date with the date of death for every deceased employee.'
    ],
    hints: ['EMPLOYEE_MASTER.person_uid = DEATH_REGISTER.person_uid',
            'date - date gives a number of days',
            'ROW_NUMBER() OVER (PARTITION BY emp_uid ORDER BY credit_date DESC) = 1 gives the last credit'],
    starters: [['Salary rows per month', 'SELECT pay_month, COUNT(*) AS rows_paid, SUM(net_amount) AS total_net\nFROM salary_payment\nGROUP BY pay_month\nORDER BY pay_month']]
  },
  {
    id: 5, title: 'Unusual salary spikes',
    concepts: ['LAG', 'LEAD', 'AVG', 'STDDEV', 'window functions'],
    tasks: [
      'Find months where net salary jumped well above the previous month.',
      'Find one-off spikes: up, then back down next month (LAG + LEAD).',
      'Find months more than 3 standard deviations above the employee\'s own average.',
      'Compare average pay by office (or department) month to month.',
      'Find unusually high arrears and allowances relative to normal monthly pay.'
    ],
    hints: ['Use payment_type = \'REGULAR\' for monthly pay; ARREARS and ALLOWANCE are separate rows',
            'LAG(net_amount) OVER (PARTITION BY emp_uid ORDER BY pay_month)',
            'AVG(...) OVER (PARTITION BY emp_uid) and STDDEV(...) OVER (PARTITION BY emp_uid)',
            'A normal pay revision is about 3%. What percentage change is suspicious?'],
    starters: [['One employee\'s pay history', 'SELECT pay_month, payment_type, gross_amount, net_amount\nFROM salary_payment\nWHERE emp_uid = \'EU00001\'\nORDER BY pay_month, payment_type']]
  }
];
window.AUDIT_NOTE = 'Everything you find is an <b>audit flag that needs verification</b>, not proof of fraud. A government employee or relative appearing in a scheme is not automatically ineligible: compare the record with the scheme\'s eligibility conditions.';
