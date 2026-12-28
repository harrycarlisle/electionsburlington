import unittest
from deck_review import review

class DeckReview(unittest.TestCase):
    def test_giveaway(self):
        self.assertTrue(review("Why does Burlington’s Brant Street Pier turn red?",
            "Fog you can’t see from Spencer Smith Park can turn the beacon red, overriding the evening’s light show."))
        self.assertFalse(review("Why does Burlington’s Brant Street Pier turn red?",
            "Burlington publishes a colour calendar for the pier. Some nights, the view from Spencer Smith Park doesn’t match."))
    def test_useful_answers_and_context(self):
        self.assertFalse(review("Why is the QEW closed?", "Drivers should take the signed detour because crews are repairing a bridge.", "Traffic"))
        self.assertTrue(review('Which trail reopened?', 'It may surprise you.'))
        self.assertTrue(review('When will the rink reopen?', 'When will the rink reopen?'))

    def test_general_reader(self):
        cases = [
            ("How 31.23 seconds earned a Burlington swimmer 50 points for Ontario", "Sports"),
            ("What 26,503 fish revealed about a damaged marsh.", "Environment"),
            ("Millcroft Phase 2 proposes 138 homes. What happens next?", "Development"),
        ]
        for title, section in cases:
            with self.subTest(title=title):
                self.assertTrue(review(title, "The local club released the results on Tuesday.", section))

    def test_plain_stakes_and_service_numbers(self):
        cases = [
            ("He won gold in karate. Then he made Ontario’s swim team", "Sports"),
            ("Burlington scored 12 points in overtime to win the title", "Sports"),
            ("Two minutes from gold, Canada loses the lead", "Sports"),
            ("Burlington lunches under $10", "Food"),
            ("Which streets close at 6 p.m.?", "Traffic"),
            ("How to earn 50 points on a library card", "Services"),
            ("Is a 2-point rise in mortgage rates likely?", "Business"),
        ]
        for title, section in cases:
            with self.subTest(title=title):
                self.assertFalse(review(title, "Burlington residents described the change on Monday.", section))

if __name__=='__main__':
    unittest.main()
