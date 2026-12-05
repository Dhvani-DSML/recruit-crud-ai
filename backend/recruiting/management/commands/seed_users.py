from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand

from recruiting.roles import ROLE_PERMISSIONS

# Demo accounts, one per role. Password = username + "123". For local demo only.
DEMO_USERS = {"recruiter": "recruiter", "manager": "hiring_manager", "viewer": "viewer"}


class Command(BaseCommand):
    help = "Create the role groups and one demo user per role."

    def handle(self, *args, **options):
        for role in ROLE_PERMISSIONS:
            Group.objects.get_or_create(name=role)

        for username, role in DEMO_USERS.items():
            user, created = User.objects.get_or_create(username=username)
            if created:
                user.set_password(username + "123")
                user.save()
            user.groups.set([Group.objects.get(name=role)])
            self.stdout.write(f"{username} -> {role}")
