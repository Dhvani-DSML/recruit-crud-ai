from django.contrib import admin

from .models import Candidate, Job, StageChange

admin.site.register(Job)
admin.site.register(Candidate)
admin.site.register(StageChange)
