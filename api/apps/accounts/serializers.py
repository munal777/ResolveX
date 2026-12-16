from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed

from apps.accounts.models import User
from apps.organizations.serializers import DepartmentSummarySerializer


class UserSummarySerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = (
            'id',
            'username',
            'email',
            'employee_id',
            'full_name',
            'role',
            'job_title',
            'specialization',
        )


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    department_detail = DepartmentSummarySerializer(source='department', read_only=True)

    class Meta:
        model = User
        fields = (
            'id',
            'username',
            'email',
            'employee_id',
            'first_name',
            'last_name',
            'full_name',
            'role',
            'department',
            'department_detail',
            'job_title',
            'phone',
            'specialization',
            'is_active',
            'date_joined',
            'last_login',
        )
        read_only_fields = ('id', 'date_joined', 'last_login')


class TechnicianRosterSerializer(UserSummarySerializer):
    department_detail = DepartmentSummarySerializer(source='department', read_only=True)
    active_ticket_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(UserSummarySerializer.Meta):
        fields = UserSummarySerializer.Meta.fields + (
            'phone',
            'department_detail',
            'active_ticket_count',
        )


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8, style={'input_type': 'password'})

    class Meta:
        model = User
        fields = (
            'username',
            'email',
            'employee_id',
            'first_name',
            'last_name',
            'password',
            'role',
            'department',
            'job_title',
            'phone',
            'specialization',
        )

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs.get('role') in (User.Role.EMPLOYEE, User.Role.SUPERVISOR) and not attrs.get('department'):
            raise serializers.ValidationError(
                {'department': 'Department is required for employees and supervisors.'}
            )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            'first_name',
            'last_name',
            'employee_id',
            'role',
            'department',
            'job_title',
            'phone',
            'specialization',
            'is_active',
        )


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('first_name', 'last_name', 'phone', 'job_title')


class LoginSerializer(serializers.Serializer):
    """Authenticate using either email or username alongside password."""

    username = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate(self, attrs):
        username = attrs.get('username')
        email = attrs.get('email')
        password = attrs.get('password')

        if not username and not email:
            raise serializers.ValidationError(
                {'non_field_errors': ['Provide either email or username along with password.']}
            )

        lookup_username = username
        if email and not username:
            matched_user = User.objects.filter(email__iexact=email.strip()).first()
            if not matched_user:
                raise AuthenticationFailed('Invalid email or password.')
            lookup_username = matched_user.username

        user = authenticate(
            request=self.context.get('request'),
            username=lookup_username,
            password=password,
        )
        if not user:
            raise AuthenticationFailed('Invalid credentials.')
        if not user.is_active:
            raise AuthenticationFailed('This user account is deactivated.')

        attrs['user'] = user
        return attrs


class LoginResponseDataSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class TokenRefreshRequestSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class TokenRefreshDataSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField(required=False)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password = serializers.CharField(write_only=True, min_length=8, style={'input_type': 'password'})
    confirm_password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_old_password(self, value: str) -> str:
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'New passwords do not match.'})
        validate_password(attrs['new_password'], user=self.context['request'].user)
        return attrs
