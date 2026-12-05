from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("jobs", views.JobViewSet, basename="job")
router.register("candidates", views.CandidateViewSet, basename="candidate")

urlpatterns = [
    path("login/", views.login),
    path("me/", views.me),
    path("pipeline/", views.pipeline),
    path("import-csv/", views.import_csv),
    path("", include(router.urls)),
]
