from django.contrib.auth.models import Group, User
from rest_framework.test import APIClient


def make_user(username, role):
    user = User.objects.create_user(username=username, password="pw")
    group, _ = Group.objects.get_or_create(name=role)
    user.groups.add(group)
    return user


def client_for(user):
    client = APIClient()
    client.force_authenticate(user)
    return client
