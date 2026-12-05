from datetime import date

from django.test import SimpleTestCase

from recruiting import cleaning


class CleaningRuleTests(SimpleTestCase):
    def test_headers(self):
        self.assertEqual(cleaning.clean_header("Full Name "), "name")
        self.assertEqual(cleaning.clean_header(" E-mail"), "email")
        self.assertIsNone(cleaning.clean_header("Favourite colour"))

    def test_name(self):
        self.assertEqual(cleaning.clean_name("  priya   sharma "), "Priya Sharma")

    def test_email(self):
        self.assertEqual(cleaning.clean_email(" Priya.Sharma@Gmail.com "), "priya.sharma@gmail.com")
        self.assertEqual(cleaning.clean_email(""), "")
        self.assertIsNone(cleaning.clean_email("sneha.k@gmail"))

    def test_phone(self):
        self.assertEqual(cleaning.clean_phone("+91 98765 43210"), "9876543210")
        self.assertEqual(cleaning.clean_phone("09876543213"), "9876543213")
        self.assertEqual(cleaning.clean_phone("(987) 654-3212"), "9876543212")
        self.assertIsNone(cleaning.clean_phone("987654321"))  # 9 digits
        self.assertIsNone(cleaning.clean_phone("0000000000"))  # placeholder

    def test_job_title(self):
        self.assertEqual(cleaning.clean_job_title("backend dev"), "Backend Developer")
        self.assertEqual(cleaning.clean_job_title("Sr. Frontend Engineer"), "Senior Frontend Engineer")
        self.assertEqual(cleaning.clean_job_title("devops eng"), "DevOps Engineer")
        self.assertEqual(cleaning.clean_job_title("QA engineer"), "QA Engineer")

    def test_stage(self):
        self.assertEqual(cleaning.clean_stage("phone screen"), ("screening", True))
        self.assertEqual(cleaning.clean_stage("OFFER"), ("offer", True))
        self.assertEqual(cleaning.clean_stage("Rejected "), ("rejected", True))
        self.assertEqual(cleaning.clean_stage("withdrawn"), ("rejected", True))
        self.assertEqual(cleaning.clean_stage("on hold"), ("applied", False))

    def test_years(self):
        self.assertEqual(cleaning.clean_years("3 yrs"), 3.0)
        self.assertEqual(cleaning.clean_years("3+"), 3.0)
        self.assertEqual(cleaning.clean_years("two"), 2.0)
        self.assertEqual(cleaning.clean_years("Fresher"), 0.0)
        self.assertEqual(cleaning.clean_years(""), "")
        self.assertIsNone(cleaning.clean_years("lots"))

    def test_notice(self):
        self.assertEqual(cleaning.clean_notice_days("Immediate joiner"), 0)
        self.assertEqual(cleaning.clean_notice_days("30 days"), 30)
        self.assertEqual(cleaning.clean_notice_days("2 months"), 60)
        self.assertEqual(cleaning.clean_notice_days("2 weeks"), 14)
        self.assertEqual(cleaning.clean_notice_days("serving notice - 20 days"), 20)
        self.assertEqual(cleaning.clean_notice_days("45"), 45)
        self.assertEqual(cleaning.clean_notice_days("N/A"), "")

    def test_skills(self):
        self.assertEqual(cleaning.clean_skills("python;django; Python ,SQL"), "python, django, SQL")
        self.assertEqual(cleaning.merge_skills("Python, SQL", "SQL, AWS"), "Python, SQL, AWS")

    def test_location(self):
        self.assertEqual(cleaning.clean_location("bengaluru"), "Bangalore")
        self.assertEqual(cleaning.clean_location(" pune "), "Pune")

    def test_dates(self):
        self.assertEqual(cleaning.clean_date("2026-11-03"), date(2026, 11, 3))
        self.assertEqual(cleaning.clean_date("03/11/2026"), date(2026, 11, 3))  # day first
        self.assertEqual(cleaning.clean_date("Nov 5 2026"), date(2026, 11, 5))
        self.assertEqual(cleaning.clean_date("15.11.2026"), date(2026, 11, 15))
        self.assertIsNone(cleaning.clean_date("someday"))

    def test_test_rows(self):
        self.assertTrue(cleaning.is_test_row("test@test.com"))
        self.assertFalse(cleaning.is_test_row("a@gmail.com"))
