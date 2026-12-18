/* Participant-facing assignment sheets. NO answers here - this file is public. */
window.ASSIGNMENTS = [
  {
    id: 1, title: 'Duplicate beneficiaries in a scheme',
    concepts: ['GROUP BY', 'HAVING', 'COUNT', 'JOIN'],
    tasks: ['In scheme, find the duplicate beneficiaries (people registered more than once in the same scheme).'],
    hints: ['Group SCHEME_BENEFICIARY by person_uid and scheme_id, then keep groups with COUNT(*) > 1',
            'Join PERSON_MASTER to show the person\'s name'],
    starters: [['Beneficiaries per scheme', 'SELECT scheme_id, COUNT(*) AS registrations\nFROM scheme_beneficiary\nGROUP BY scheme_id\nORDER BY scheme_id']]
  },
  {
    id: 2, title: 'Employees and their relatives receiving benefits',
    concepts: ['INNER JOIN', 'multi-table joins'],
    tasks: ['In scheme, find the employees and their relatives receiving benefits.',
            'Do it in two parts: the relatives of employees, and the employees themselves.'],
    hints: ['FAMILY_MEMBER.emp_uid links a relative to the employee; FAMILY_MEMBER.person_uid is the relative\'s own ID',
            'EMPLOYEE_MASTER.person_uid = SCHEME_BENEFICIARY.person_uid finds employees who are beneficiaries',
            'Appearing in a scheme is NOT automatically ineligible. Check the scheme criteria.'],
    starters: [['Employee households', 'SELECT e.emp_uid, e.emp_name, f.relation, f.name\nFROM employee_master e\nJOIN family_member f ON f.emp_uid = e.emp_uid\nORDER BY e.emp_uid\nFETCH FIRST 20 ROWS ONLY']]
  },
  {
    id: 3, title: 'Dead beneficiaries in a scheme',
    concepts: ['JOIN', 'date comparison'],
    tasks: ['In scheme, find any dead beneficiary.',
            'Then find the payments credited after the date of death.'],
    hints: ['Join SCHEME_BENEFICIARY to DEATH_REGISTER on person_uid',
            'Compare credit_date with date_of_death, and look only at CREDITED payments'],
    starters: [['Death register', 'SELECT * FROM death_register\nORDER BY date_of_death\nFETCH FIRST 20 ROWS ONLY']]
  },
  {
    id: 4, title: 'Dead employees still receiving salary',
    concepts: ['JOIN', 'date comparison', 'aggregation'],
    tasks: ['In employee, find dead employees still receiving salary.'],
    hints: ['EMPLOYEE_MASTER.person_uid = DEATH_REGISTER.person_uid',
            'Join SALARY_PAYMENT and keep rows credited after date_of_death, then GROUP BY employee'],
    starters: [['Salary rows per month', 'SELECT pay_month, COUNT(*) AS rows_paid, SUM(net_amount) AS total_net\nFROM salary_payment\nGROUP BY pay_month\nORDER BY pay_month']]
  },
  {
    id: 5, title: 'Salary spikes',
    concepts: ['LAG', 'window functions'],
    tasks: ['In employee, find any spike in salary.'],
    hints: ['Use payment_type = \'REGULAR\' for monthly pay; ARREARS and ALLOWANCE are separate rows',
            'LAG(net_amount) OVER (PARTITION BY emp_uid ORDER BY pay_month) gives the previous month',
            'A normal pay revision is about 3%. What percentage change is suspicious?'],
    starters: [['One employee\'s pay history', 'SELECT pay_month, payment_type, gross_amount, net_amount\nFROM salary_payment\nWHERE emp_uid = \'EU00001\'\nORDER BY pay_month, payment_type']]
  },
  {
    id: 6, title: 'Duplicate benefit payments',
    concepts: ['GROUP BY', 'HAVING', 'COUNT'],
    tasks: ['Find duplicate benefit payments (same person, scheme and month).'],
    hints: ['GROUP BY person_uid, scheme_id, benefit_month in SCHEME_PAYMENT',
            'HAVING COUNT(*) > 1'],
    starters: [['Payments per scheme', 'SELECT scheme_id, COUNT(*) AS payments, SUM(benefit_amount) AS total\nFROM scheme_payment\nGROUP BY scheme_id\nORDER BY scheme_id']]
  }
];
window.AUDIT_NOTE = 'Everything you find is an <b>audit flag that needs verification</b>, not proof of fraud. A government employee or relative appearing in a scheme is not automatically ineligible: compare the record with the scheme\'s eligibility conditions.';
