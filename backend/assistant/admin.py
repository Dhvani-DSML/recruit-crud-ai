from django.contrib import admin

from .models import PolicyDocument, ProposedAction

admin.site.register(PolicyDocument)
admin.site.register(ProposedAction)
