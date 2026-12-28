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

if __name__=='__main__':
    unittest.main()
